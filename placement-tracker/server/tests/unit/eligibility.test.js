const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { evaluateEligibility } = require('../../utils/eligibilityHelper');

describe('Eligibility Engine - Core Logic Unit Tests', () => {
  const baseCompany = {
    name: 'TechCorp Solutions',
    eligibilityCriteria: {
      minCGPA: 7.0,
      maxBacklogs: 0,
      branches: ['CSE', 'IT', 'ECE'],
    },
  };

  const eligibleStudent = {
    name: 'Anoop Rao',
    rollNo: '4SF21CS001',
    branch: 'CSE',
    cgpa: 8.5,
    backlogs: 0,
    isPlaced: false,
  };

  it('should return isEligible = true when student meets all criteria', () => {
    const result = evaluateEligibility(eligibleStudent, baseCompany);
    assert.equal(result.isEligible, true);
    assert.equal(result.checks.length, 4);
    assert.ok(result.checks.every(c => c.passed));
  });

  it('should fail when student CGPA is below minimum threshold', () => {
    const lowCgpaStudent = { ...eligibleStudent, cgpa: 6.95 };
    const result = evaluateEligibility(lowCgpaStudent, baseCompany);
    assert.equal(result.isEligible, false);

    const cgpaCheck = result.checks.find(c => c.type === 'cgpa');
    assert.equal(cgpaCheck.passed, false);
    assert.match(cgpaCheck.reason, /below required 7/);
  });

  it('should pass when student CGPA exactly equals minimum threshold', () => {
    const boundaryStudent = { ...eligibleStudent, cgpa: 7.0 };
    const result = evaluateEligibility(boundaryStudent, baseCompany);
    assert.equal(result.isEligible, true);

    const cgpaCheck = result.checks.find(c => c.type === 'cgpa');
    assert.equal(cgpaCheck.passed, true);
  });

  it('should fail when student has backlogs exceeding maximum allowed', () => {
    const backlogStudent = { ...eligibleStudent, backlogs: 1 };
    const result = evaluateEligibility(backlogStudent, baseCompany);
    assert.equal(result.isEligible, false);

    const backlogCheck = result.checks.find(c => c.type === 'backlogs');
    assert.equal(backlogCheck.passed, false);
    assert.match(backlogCheck.reason, /exceed maximum allowed/);
  });

  it('should pass when student backlogs are within allowed threshold', () => {
    const companyAllowingBacklogs = {
      ...baseCompany,
      eligibilityCriteria: {
        ...baseCompany.eligibilityCriteria,
        maxBacklogs: 2,
      },
    };
    const studentWithAllowedBacklogs = { ...eligibleStudent, backlogs: 2 };
    const result = evaluateEligibility(studentWithAllowedBacklogs, companyAllowingBacklogs);
    assert.equal(result.isEligible, true);

    const backlogCheck = result.checks.find(c => c.type === 'backlogs');
    assert.equal(backlogCheck.passed, true);
  });

  it('should fail when student branch is not in the eligible branches list', () => {
    const civilStudent = { ...eligibleStudent, branch: 'CE' };
    const result = evaluateEligibility(civilStudent, baseCompany);
    assert.equal(result.isEligible, false);

    const branchCheck = result.checks.find(c => c.type === 'branch');
    assert.equal(branchCheck.passed, false);
    assert.match(branchCheck.reason, /not in eligible list/);
  });

  it('should allow all branches when branches array is empty or unspecified', () => {
    const openDrive = {
      name: 'Open Drive Corp',
      eligibilityCriteria: {
        minCGPA: 6.0,
        maxBacklogs: 1,
        branches: [],
      },
    };
    const mechStudent = { ...eligibleStudent, branch: 'ME', cgpa: 7.2, backlogs: 0 };
    const result = evaluateEligibility(mechStudent, openDrive);
    assert.equal(result.isEligible, true);

    const branchCheck = result.checks.find(c => c.type === 'branch');
    assert.equal(branchCheck.passed, true);
    assert.equal(branchCheck.rule, 'All Branches Eligible');
  });

  it('should fail when student is already marked placed', () => {
    const placedStudent = { ...eligibleStudent, isPlaced: true };
    const result = evaluateEligibility(placedStudent, baseCompany);
    assert.equal(result.isEligible, false);

    const placementCheck = result.checks.find(c => c.type === 'placement_status');
    assert.equal(placementCheck.passed, false);
    assert.equal(placementCheck.studentValue, 'Placed');
  });

  it('should return isEligible = false with profile error when student is null or undefined', () => {
    const result = evaluateEligibility(null, baseCompany);
    assert.equal(result.isEligible, false);
    assert.equal(result.checks.length, 1);
    assert.equal(result.checks[0].type, 'profile');
    assert.equal(result.checks[0].passed, false);
  });

  it('should handle company object with flattened eligibilityCriteria structure gracefully', () => {
    const flatCompanyCriteria = {
      minCGPA: 6.5,
      maxBacklogs: 0,
      branches: ['CSE'],
    };
    const result = evaluateEligibility(eligibleStudent, flatCompanyCriteria);
    assert.equal(result.isEligible, true);
  });
});
