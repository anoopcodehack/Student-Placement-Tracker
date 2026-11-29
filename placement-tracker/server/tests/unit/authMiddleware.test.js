const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { protect, adminOnly } = require('../../middleware/auth');
const User = require('../../models/User');

describe('Auth Middleware - Unit Tests', () => {
  const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';
  let originalFindById;

  beforeEach(() => {
    originalFindById = User.findById;
  });

  afterEach(() => {
    User.findById = originalFindById;
  });

  function createMockRes() {
    return {
      statusCode: null,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.body = data;
        return this;
      },
    };
  }

  describe('protect middleware', () => {
    it('should return 401 if no authorization header is present', async () => {
      const req = { headers: {} };
      const res = createMockRes();
      let nextCalled = false;

      await protect(req, res, () => { nextCalled = true; });

      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.body, { success: false, message: 'No token provided' });
      assert.equal(nextCalled, false);
    });

    it('should return 401 if authorization header does not start with Bearer', async () => {
      const req = { headers: { authorization: 'Basic some-base64-token' } };
      const res = createMockRes();
      let nextCalled = false;

      await protect(req, res, () => { nextCalled = true; });

      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.body, { success: false, message: 'No token provided' });
      assert.equal(nextCalled, false);
    });

    it('should return 401 if token is invalid or malformed', async () => {
      const req = { headers: { authorization: 'Bearer invalid-jwt-token' } };
      const res = createMockRes();
      let nextCalled = false;

      await protect(req, res, () => { nextCalled = true; });

      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.body, { success: false, message: 'Invalid token' });
      assert.equal(nextCalled, false);
    });

    it('should return 401 if token is valid but user no longer exists', async () => {
      const token = jwt.sign({ id: 'non_existent_id' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = createMockRes();
      let nextCalled = false;

      User.findById = () => ({
        select: async () => null,
      });

      await protect(req, res, () => { nextCalled = true; });

      assert.equal(res.statusCode, 401);
      assert.deepEqual(res.body, { success: false, message: 'User not found' });
      assert.equal(nextCalled, false);
    });

    it('should attach user to req and call next() when token and user are valid', async () => {
      const mockUser = {
        _id: 'user_123',
        name: 'Jane Doe',
        email: 'jane@college.edu',
        role: 'student',
      };
      const token = jwt.sign({ id: mockUser._id }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = createMockRes();
      let nextCalled = false;

      User.findById = (id) => ({
        select: async (exclude) => {
          assert.equal(id, mockUser._id);
          assert.equal(exclude, '-password');
          return mockUser;
        },
      });

      await protect(req, res, () => { nextCalled = true; });

      assert.equal(nextCalled, true);
      assert.deepEqual(req.user, mockUser);
      assert.equal(res.statusCode, null);
    });
  });

  describe('adminOnly middleware', () => {
    it('should return 403 if req.user is undefined', () => {
      const req = {};
      const res = createMockRes();
      let nextCalled = false;

      adminOnly(req, res, () => { nextCalled = true; });

      assert.equal(res.statusCode, 403);
      assert.deepEqual(res.body, { success: false, message: 'Admin access required' });
      assert.equal(nextCalled, false);
    });

    it('should return 403 if req.user role is not admin', () => {
      const req = { user: { role: 'student', name: 'Student 1' } };
      const res = createMockRes();
      let nextCalled = false;

      adminOnly(req, res, () => { nextCalled = true; });

      assert.equal(res.statusCode, 403);
      assert.deepEqual(res.body, { success: false, message: 'Admin access required' });
      assert.equal(nextCalled, false);
    });

    it('should call next() if req.user role is admin', () => {
      const req = { user: { role: 'admin', name: 'TPO Officer' } };
      const res = createMockRes();
      let nextCalled = false;

      adminOnly(req, res, () => { nextCalled = true; });

      assert.equal(nextCalled, true);
      assert.equal(res.statusCode, null);
    });
  });
});
