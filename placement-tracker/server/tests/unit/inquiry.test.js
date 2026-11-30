const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Inquiry = require('../../models/Inquiry');

describe('Placement Inquiry Model & Validation Unit Tests', () => {
  test('creates a valid Inquiry instance with required fields', () => {
    const inquiry = new Inquiry({
      name: '  Kavya Rao  ',
      email: '  Kavya.Rao@example.com  ',
      phone: ' +91 9876543210 ',
      subject: 'Placement Drive Schedule',
      message: 'When is the upcoming drive for 2027 batch?',
    });

    const error = inquiry.validateSync();
    assert.equal(error, undefined, 'Validation should pass for valid inquiry');
    assert.equal(inquiry.name, 'Kavya Rao');
    assert.equal(inquiry.email, 'kavya.rao@example.com');
    assert.equal(inquiry.status, 'new');
    assert.ok(inquiry.createdAt instanceof Date);
  });

  test('fails validation when required fields (name, email, message) are missing', () => {
    const inquiry = new Inquiry({});
    const error = inquiry.validateSync();
    assert.ok(error, 'Should produce validation error for empty inquiry');
    assert.ok(error.errors.name, 'Name should be required');
    assert.ok(error.errors.email, 'Email should be required');
    assert.ok(error.errors.message, 'Message should be required');
  });

  test('applies default subject and status when not provided', () => {
    const inquiry = new Inquiry({
      name: 'Rohan Shetty',
      email: 'rohan@example.com',
      message: 'Inquiring about eligibility requirements.',
    });

    assert.equal(inquiry.subject, 'General Placement Inquiry');
    assert.equal(inquiry.status, 'new');
  });

  test('rejects invalid status value outside enum', () => {
    const inquiry = new Inquiry({
      name: 'Rohan Shetty',
      email: 'rohan@example.com',
      message: 'Test message',
      status: 'invalid_status_type',
    });

    const error = inquiry.validateSync();
    assert.ok(error, 'Should produce validation error for invalid status');
    assert.ok(error.errors.status, 'Status error should exist');
  });

  test('accepts valid statuses in enum: new, in_progress, resolved, closed', () => {
    const validStatuses = ['new', 'in_progress', 'resolved', 'closed'];
    for (const status of validStatuses) {
      const inquiry = new Inquiry({
        name: 'Test Student',
        email: 'test@example.com',
        message: 'Status check inquiry',
        status,
      });
      assert.equal(inquiry.validateSync(), undefined, `Status "${status}" should be valid`);
      assert.equal(inquiry.status, status);
    }
  });
});
