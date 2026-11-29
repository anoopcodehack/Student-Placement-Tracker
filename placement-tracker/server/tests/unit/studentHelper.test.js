const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { parseBranchAndBatch, ensureStudentForUser } = require('../../utils/studentHelper');
const Student = require('../../models/Student');

describe('Student Helper - Unit Tests', () => {
  describe('parseBranchAndBatch()', () => {
    it('should map USN branches correctly', () => {
      assert.equal(parseBranchAndBatch('4SF24CS002').branch, 'CSE');
      assert.equal(parseBranchAndBatch('4SF21IS045').branch, 'IT');
      assert.equal(parseBranchAndBatch('4SF22EC010').branch, 'ECE');
      assert.equal(parseBranchAndBatch('4SF23EE015').branch, 'EEE');
      assert.equal(parseBranchAndBatch('4SF21ME033').branch, 'ME');
      assert.equal(parseBranchAndBatch('4SF20CV012').branch, 'CE');
      assert.equal(parseBranchAndBatch('4SF23AI088').branch, 'AIDS');
      assert.equal(parseBranchAndBatch('4SF23ML019').branch, 'AIML');
      assert.equal(parseBranchAndBatch('4SF22CD005').branch, 'CSD');
      assert.equal(parseBranchAndBatch('4SF21XX999').branch, 'Other');
    });

    it('should calculate graduation batch accurately based on 4-year degree duration', () => {
      assert.equal(parseBranchAndBatch('4SF24CS002').batch, 2028); // 2024 + 4
      assert.equal(parseBranchAndBatch('4SF21IS045').batch, 2025); // 2021 + 4
      assert.equal(parseBranchAndBatch('4SF22EC010').batch, 2026); // 2022 + 4
      assert.equal(parseBranchAndBatch('4SF19ME001').batch, 2023); // 2019 + 4
    });

    it('should return safe defaults when roll number is empty or null', () => {
      const fallback = parseBranchAndBatch(null);
      assert.equal(fallback.branch, 'CSE');
      assert.equal(typeof fallback.batch, 'number');

      const emptyFallback = parseBranchAndBatch('');
      assert.equal(emptyFallback.branch, 'CSE');
    });
  });

  describe('ensureStudentForUser()', () => {
    let origFindById, origFindOne, origCreate;

    beforeEach(() => {
      origFindById = Student.findById;
      origFindOne = Student.findOne;
      origCreate = Student.create;
    });

    afterEach(() => {
      Student.findById = origFindById;
      Student.findOne = origFindOne;
      Student.create = origCreate;
    });

    it('should return null if user is not a student', async () => {
      const nonStudent = { role: 'admin', isStudent: false, rollNo: '' };
      const result = await ensureStudentForUser(nonStudent);
      assert.equal(result, null);
    });

    it('should return existing student by user.studentRef if already linked', async () => {
      const existingStudent = {
        _id: 'stud_123',
        name: 'Rahul',
        rollNo: '4SF21CS088',
        email: 'rahul@sahyadri.edu',
        save: async () => {},
      };

      Student.findById = async (id) => {
        assert.equal(id, 'stud_123');
        return existingStudent;
      };

      const user = {
        _id: 'user_123',
        role: 'student',
        isStudent: true,
        studentRef: 'stud_123',
        rollNo: '4SF21CS088',
        email: 'rahul@sahyadri.edu',
        save: async () => {},
      };

      const result = await ensureStudentForUser(user);
      assert.equal(result._id, 'stud_123');
    });

    it('should find student by rollNo if studentRef is missing, and link studentRef to user', async () => {
      const existingStudent = {
        _id: 'stud_456',
        rollNo: '4SF21CS099',
        email: 'rahul99@sahyadri.edu',
        save: async () => {},
      };

      Student.findById = async () => null;
      Student.findOne = async (query) => {
        if (query.rollNo === '4SF21CS099') return existingStudent;
        return null;
      };

      let userSaved = false;
      const user = {
        _id: 'user_456',
        role: 'student',
        isStudent: true,
        rollNo: '4SF21CS099',
        email: 'rahul99@sahyadri.edu',
        save: async () => { userSaved = true; },
      };

      const result = await ensureStudentForUser(user);
      assert.equal(result._id, 'stud_456');
      assert.equal(user.studentRef, 'stud_456');
      assert.equal(userSaved, true);
    });

    it('should auto-create a new Student profile if none exists and link it to user', async () => {
      Student.findById = async () => null;
      Student.findOne = async () => null;

      let createdData = null;
      Student.create = async (data) => {
        createdData = data;
        return {
          _id: 'new_stud_789',
          ...data,
          save: async () => {},
        };
      };

      let userSaved = false;
      const user = {
        _id: 'user_789',
        name: 'Priya Nayak',
        role: 'student',
        isStudent: true,
        rollNo: '4SF22EC040',
        email: 'priya@sahyadri.edu',
        save: async () => { userSaved = true; },
      };

      const result = await ensureStudentForUser(user);
      assert.equal(result._id, 'new_stud_789');
      assert.equal(createdData.branch, 'ECE');
      assert.equal(createdData.batch, 2026);
      assert.equal(createdData.rollNo, '4SF22EC040');
      assert.equal(createdData.email, 'priya@sahyadri.edu');
      assert.equal(user.studentRef, 'new_stud_789');
      assert.equal(userSaved, true);
    });
  });
});
