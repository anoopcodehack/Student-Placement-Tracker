/**
 * Flash Drive High-Concurrency & Fair-Share Registration Engine
 * 
 * Provides:
 * 1. Token Bucket Rate Limiting for Flash Applications (Anti-bot / Anti-spam)
 * 2. Idempotency Manager to guarantee exactly-once execution on network retries
 * 3. Atomic Conditional Slot Reservation (Guarantees zero oversubscription without DB deadlocks)
 * 4. Atomic Rollback & Slot Release on cancellation or failure
 */

const Company = require('../models/Company');

// ── 1. Token Bucket Rate Limiter ──
class FlashRateLimiter {
  constructor(capacity = 5, refillIntervalMs = 10000) {
    this.capacity = capacity;
    this.refillIntervalMs = refillIntervalMs;
    this.buckets = new Map();

    // Auto-cleanup stale buckets every 5 minutes to prevent memory leaks
    setInterval(() => this.cleanup(), 5 * 60 * 1000).unref();
  }

  isAllowed(key) {
    const now = Date.now();
    let bucket = this.buckets.get(key);

    if (!bucket) {
      bucket = { tokens: this.capacity - 1, lastRefill: now };
      this.buckets.set(key, bucket);
      return { allowed: true, remaining: this.capacity - 1 };
    }

    // Refill tokens based on elapsed time
    const elapsed = now - bucket.lastRefill;
    if (elapsed > this.refillIntervalMs) {
      bucket.tokens = this.capacity;
      bucket.lastRefill = now;
    }

    if (bucket.tokens > 0) {
      bucket.tokens -= 1;
      return { allowed: true, remaining: bucket.tokens };
    }

    const retryAfterSeconds = Math.ceil((this.refillIntervalMs - elapsed) / 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, retryAfterSeconds),
    };
  }

  cleanup() {
    const now = Date.now();
    for (const [key, bucket] of this.buckets.entries()) {
      if (now - bucket.lastRefill > this.refillIntervalMs * 3) {
        this.buckets.delete(key);
      }
    }
  }
}

// ── 2. In-Memory Idempotency Manager ──
class IdempotencyManager {
  constructor(ttlMs = 120000) {
    this.cache = new Map();
    this.ttlMs = ttlMs;

    setInterval(() => this.evictStale(), 60000).unref();
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.response;
  }

  set(key, response) {
    this.cache.set(key, {
      response,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  evictStale() {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
      }
    }
  }
}

const flashLimiter = new FlashRateLimiter(5, 10000); // 5 applies per 10s per student
const idempotencyManager = new IdempotencyManager(120000); // 2 min window

/**
 * Atomically reserve a slot for a drive.
 * Uses atomic conditional update ($inc with $lt) to prevent race conditions.
 */
async function reserveDriveSlot(companyId) {
  const company = await Company.findById(companyId);
  if (!company) {
    return { success: false, status: 404, message: 'Drive / Company not found' };
  }

  const isCapped = company.isFlashDrive && company.maxSlots > 0;

  // Window check if active
  const now = new Date();
  if (company.flashRegistrationStart && now < company.flashRegistrationStart) {
    return {
      success: false,
      status: 403,
      message: `Flash registration has not started yet. Opens at ${new Date(company.flashRegistrationStart).toLocaleTimeString()}`,
    };
  }
  if (company.flashRegistrationEnd && now > company.flashRegistrationEnd) {
    return {
      success: false,
      status: 403,
      message: 'Flash registration window has ended',
    };
  }

  if (!isCapped) {
    // Unlimited drive: track count atomically without slot boundary check
    const updated = await Company.findByIdAndUpdate(
      companyId,
      { $inc: { registeredCount: 1 } },
      { new: true }
    );
    return {
      success: true,
      company: updated,
      isFlashDrive: false,
      maxSlots: 0,
      registeredCount: updated?.registeredCount || 1,
      slotsRemaining: null,
    };
  }

  // ATOMIC CONDITIONAL UPDATE:
  // Strictly checks registeredCount < maxSlots inside MongoDB engine lock
  const reservedCompany = await Company.findOneAndUpdate(
    {
      _id: companyId,
      $or: [
        { registeredCount: { $lt: company.maxSlots } },
        { registeredCount: { $exists: false } }
      ]
    },
    {
      $inc: { registeredCount: 1 }
    },
    { new: true }
  );

  if (!reservedCompany) {
    return {
      success: false,
      status: 409,
      message: `Registration full! All ${company.maxSlots} slots for ${company.name} have been claimed.`,
      isSlotFull: true,
    };
  }

  const slotsRemaining = Math.max(0, reservedCompany.maxSlots - reservedCompany.registeredCount);

  return {
    success: true,
    company: reservedCompany,
    isFlashDrive: true,
    maxSlots: reservedCompany.maxSlots,
    registeredCount: reservedCompany.registeredCount,
    slotsRemaining,
  };
}

/**
 * Atomically release a reserved slot (used on student withdrawal or rollback on error)
 */
async function releaseDriveSlot(companyId) {
  try {
    const updated = await Company.findOneAndUpdate(
      { _id: companyId, registeredCount: { $gt: 0 } },
      { $inc: { registeredCount: -1 } },
      { new: true }
    );
    return updated;
  } catch (err) {
    console.error('[FlashDriveEngine] Slot release error:', err.message);
    return null;
  }
}

module.exports = {
  flashLimiter,
  idempotencyManager,
  reserveDriveSlot,
  releaseDriveSlot,
};
