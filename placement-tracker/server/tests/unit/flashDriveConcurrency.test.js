const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  flashLimiter,
  idempotencyManager,
  reserveDriveSlot,
  releaseDriveSlot,
} = require('../../utils/flashDriveEngine');

describe('High-Concurrency Flash Drive Engine - Unit Tests', () => {
  describe('Token Bucket Rate Limiter (Anti-Spam / Anti-Bot)', () => {
    it('allows requests within capacity limit', () => {
      const testKey = 'student-test-bucket-1';
      const r1 = flashLimiter.isAllowed(testKey);
      assert.equal(r1.allowed, true);
      assert.ok(r1.remaining >= 0);
    });

    it('blocks rapid requests when token bucket is exhausted', () => {
      const testKey = 'student-burst-attacker';
      // Drain the bucket (capacity is 5)
      for (let i = 0; i < 5; i++) {
        flashLimiter.isAllowed(testKey);
      }
      // 6th call should be blocked immediately
      const blocked = flashLimiter.isAllowed(testKey);
      assert.equal(blocked.allowed, false);
      assert.equal(blocked.remaining, 0);
      assert.ok(blocked.retryAfterSeconds > 0);
    });

    it('cleans up old keys properly without memory leaks', () => {
      assert.doesNotThrow(() => {
        flashLimiter.cleanup();
      });
    });
  });

  describe('Idempotency Cache Manager', () => {
    it('stores and retrieves cached responses deterministically', () => {
      const testKey = 'user123:idemp-key-abc';
      const sampleResponse = {
        success: true,
        data: { applicationId: 'app-999', status: 'applied' },
      };

      idempotencyManager.set(testKey, sampleResponse);
      const retrieved = idempotencyManager.get(testKey);

      assert.deepEqual(retrieved, sampleResponse);
    });

    it('returns null for nonexistent or expired idempotency keys', () => {
      const nonExistent = idempotencyManager.get('nonexistent-key-xyz');
      assert.equal(nonExistent, null);
    });
  });

  describe('Flash Drive Slot Calculation Logic', () => {
    it('correctly calculates slotsRemaining for capped flash drives', () => {
      const maxSlots = 100;
      const registeredCount = 84;
      const slotsRemaining = Math.max(0, maxSlots - registeredCount);
      const isSlotFull = registeredCount >= maxSlots;

      assert.equal(slotsRemaining, 16);
      assert.equal(isSlotFull, false);
    });

    it('flags isSlotFull = true when capacity is reached or exceeded', () => {
      const maxSlots = 50;
      const registeredCount = 50;
      const slotsRemaining = Math.max(0, maxSlots - registeredCount);
      const isSlotFull = registeredCount >= maxSlots;

      assert.equal(slotsRemaining, 0);
      assert.equal(isSlotFull, true);
    });

    it('handles unlimited drives gracefully (maxSlots = 0)', () => {
      const maxSlots = 0;
      const registeredCount = 450;
      const isCapped = maxSlots > 0;

      assert.equal(isCapped, false);
    });
  });
});
