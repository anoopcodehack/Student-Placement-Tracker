const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Notification = require('../../models/Notification');
const {
  emitNotification,
  emitDriveTickerUpdate,
  emitRoundShortlistPush,
} = require('../../socket/socketHandler');

describe('Real-Time WebSocket Event Stream - Unit Tests', () => {
  test('emitDriveTickerUpdate broadcasts drive:ticker_update globally with live applicant count', () => {
    const emittedEvents = [];
    const mockIo = {
      emit: (eventName, payload) => {
        emittedEvents.push({ eventName, payload });
      },
    };

    const event = emitDriveTickerUpdate(mockIo, {
      companyId: 'comp_123',
      companyName: 'Microsoft',
      applicantsCount: 42,
      registeredCount: 42,
      maxSlots: 100,
      slotsRemaining: 58,
      isSlotFull: false,
      eventType: 'applied',
      studentBranch: 'CSE',
    });

    assert.equal(emittedEvents.length, 1);
    assert.equal(emittedEvents[0].eventName, 'drive:ticker_update');
    assert.equal(emittedEvents[0].payload.applicantsCount, 42);
    assert.equal(emittedEvents[0].payload.recentDeltaText, '42 students applied just now');
    assert.equal(event.slotsRemaining, 58);
  });

  test('emitRoundShortlistPush persists notification and emits targeted shortlist socket push', async () => {
    const originalCreate = Notification.create;
    Notification.create = async (data) => ({
      _id: 'notif_shortlist_99',
      ...data,
      createdAt: new Date('2026-12-03T08:00:00Z'),
    });

    const roomEmissions = [];
    const mockIo = {
      to: (roomId) => ({
        emit: (eventName, payload) => {
          roomEmissions.push({ roomId, eventName, payload });
        },
      }),
    };

    try {
      const saved = await emitRoundShortlistPush(mockIo, {
        userId: 'user_student_77',
        companyId: 'comp_aws',
        companyName: 'Amazon AWS',
        roundLabel: 'Round 2 — System Design',
        details: 'Join at 2:00 PM',
      });

      assert.equal(saved._id, 'notif_shortlist_99');
      assert.equal(saved.type, 'shortlist');
      assert.equal(roomEmissions.length, 2);
      assert.equal(roomEmissions[0].roomId, 'user_student_77');
      assert.equal(roomEmissions[0].eventName, 'notification');
      assert.equal(roomEmissions[1].roomId, 'user_student_77');
      assert.equal(roomEmissions[1].eventName, 'drive:shortlist_push');
      assert.equal(roomEmissions[1].payload.roundLabel, 'Round 2 — System Design');
    } finally {
      Notification.create = originalCreate;
    }
  });

  test('emitNotification & emitDriveTickerUpdate handle null io safely without crashing', async () => {
    const originalCreate = Notification.create;
    Notification.create = async (data) => ({ _id: 'notif_1', ...data, createdAt: new Date() });

    try {
      const saved = await emitNotification(null, 'u1', { message: 'Safe check', type: 'drive' });
      assert.equal(saved._id, 'notif_1');
      assert.equal(emitDriveTickerUpdate(null, { companyId: 'c1', applicantsCount: 1 }), null);
    } finally {
      Notification.create = originalCreate;
    }
  });
});
