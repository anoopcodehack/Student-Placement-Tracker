const Notification = require('../models/Notification');

/**
 * Persists a notification in MongoDB first so it survives page refreshes,
 * then delivers it immediately over Socket.IO to the target user room.
 */
const emitNotification = async (io, userId, notification) => {
  const saved = await Notification.create({
    user: userId,
    message: notification.message,
    type: notification.type || 'general',
    link: notification.link || '',
  });

  if (io) {
    io.to(String(userId)).emit('notification', {
      _id: saved._id,
      message: notification.message,
      type: notification.type || 'general',
      link: notification.link || '',
      read: false,
      urgent: Boolean(notification.urgent),
      roundLabel: notification.roundLabel || '',
      companyName: notification.companyName || '',
      timestamp: saved.createdAt,
    });
  }

  return saved;
};

/**
 * Broadcasts live applicant & flash-slot counts to all connected clients
 * whenever a student applies or withdraws, eliminating client polling.
 */
const emitDriveTickerUpdate = (io, payload) => {
  if (!io || !payload?.companyId) return null;
  const event = {
    companyId: String(payload.companyId),
    companyName: payload.companyName || '',
    applicantsCount: Number(payload.applicantsCount || 0),
    registeredCount: Number(payload.registeredCount ?? payload.applicantsCount ?? 0),
    maxSlots: Number(payload.maxSlots || 0),
    slotsRemaining: payload.slotsRemaining ?? null,
    isSlotFull: Boolean(payload.isSlotFull),
    eventType: payload.eventType || 'applied',
    studentBranch: payload.studentBranch || '',
    recentDeltaText: payload.recentDeltaText || `${payload.applicantsCount} students applied just now`,
    timestamp: new Date().toISOString(),
  };

  io.emit('drive:ticker_update', event);
  return event;
};

/**
 * Pushes an urgent real-time Round Shortlist event directly to a student's socket room,
 * triggering browser audio chimes, toast alerts, and native Web Push notifications.
 */
const emitRoundShortlistPush = async (io, {
  userId,
  companyId,
  companyName,
  roundLabel = 'Round 2',
  details = '',
  status = 'shortlisted',
  link = '/drives',
}) => {
  const message = `🎯 SHORTLIST ALERT (${companyName}): You are shortlisted for ${roundLabel}!${details ? ` ${details}` : ''}`;

  const saved = await emitNotification(io, userId, {
    message,
    type: 'shortlist',
    link,
    urgent: true,
    roundLabel,
    companyName,
  });

  if (io) {
    io.to(String(userId)).emit('drive:shortlist_push', {
      _id: saved._id,
      companyId: String(companyId || ''),
      companyName,
      roundLabel,
      details,
      status,
      message,
      link,
      timestamp: saved.createdAt || new Date().toISOString(),
    });
  }

  return saved;
};

module.exports = {
  emitNotification,
  emitDriveTickerUpdate,
  emitRoundShortlistPush,
};
