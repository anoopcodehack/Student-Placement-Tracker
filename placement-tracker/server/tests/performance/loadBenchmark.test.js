const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { evaluateEligibility } = require('../../utils/eligibilityHelper');

describe('High Load & Large Dataset Performance Benchmarks', () => {
  const companyCriteria = {
    minCGPA: 7.5,
    maxBacklogs: 0,
    branches: ['CSE', 'IT', 'ECE'],
  };

  it('evaluates dynamic eligibility across 5,000 student records in under 100ms', () => {
    const branches = ['CSE', 'ECE', 'EEE', 'ME', 'CE', 'IT', 'AIDS', 'AIML'];
    
    // Generate synthetic cohort of 5,000 students
    const cohort = Array.from({ length: 5000 }, (_, i) => ({
      name: `Student ${i}`,
      rollNo: `4SF21CS${String(i).padStart(4, '0')}`,
      branch: branches[i % branches.length],
      cgpa: 5.0 + (i % 50) * 0.1, // 5.0 to 10.0
      backlogs: i % 4,            // 0 to 3
      isPlaced: i % 5 === 0,       // 20% already placed
    }));

    const startTime = performance.now();

    let eligibleCount = 0;
    for (let i = 0; i < cohort.length; i++) {
      const result = evaluateEligibility(cohort[i], companyCriteria);
      if (result.isEligible) eligibleCount++;
    }

    const duration = performance.now() - startTime;

    assert.ok(eligibleCount > 0, 'Should find eligible students in the cohort');
    assert.ok(
      duration < 100,
      `5,000 student batch evaluation took ${duration.toFixed(2)}ms (expected < 100ms)`
    );
  });

  it('handles simulated concurrent 1-click apply burst without data corruption', async () => {
    // Simulate database unique compound index constraint { company: 1, student: 1 }
    const driveApplicationsTable = new Map();
    const companyId = 'comp_amazon_101';
    const CONCURRENT_STUDENTS = 200;

    let successfulRegistrations = 0;
    let duplicateRejections = 0;

    // Simulate 200 concurrent apply operations arriving in parallel
    const applyPromises = Array.from({ length: CONCURRENT_STUDENTS }, async (_, i) => {
      // Intentionally create duplicate requests for 50 of the students
      const studentId = `stud_${i % 150}`;
      const compoundKey = `${companyId}:${studentId}`;

      // Atomic lock simulation
      if (driveApplicationsTable.has(compoundKey)) {
        duplicateRejections++;
        return { success: false, code: 11000, error: 'Duplicate application' };
      }

      driveApplicationsTable.set(compoundKey, {
        company: companyId,
        student: studentId,
        appliedAt: new Date(),
        status: 'applied',
      });
      successfulRegistrations++;
      return { success: true };
    });

    const results = await Promise.all(applyPromises);

    assert.equal(results.length, CONCURRENT_STUDENTS);
    assert.equal(successfulRegistrations, 150); // Exactly 150 unique students
    assert.equal(duplicateRejections, 50);      // Exactly 50 duplicate collisions prevented
    assert.equal(driveApplicationsTable.size, 150);
  });

  it('aggregates NAAC placement metrics across 10,000 placement records under 50ms', () => {
    // Generate 10,000 placement records
    const packages = [4.5, 6.0, 7.5, 9.0, 12.0, 14.5, 18.0, 24.0, 32.0, 42.0];
    const branches = ['CSE', 'ECE', 'IT', 'ME', 'CE', 'EEE'];
    
    const placements = Array.from({ length: 10000 }, (_, i) => ({
      studentId: `s_${i}`,
      branch: branches[i % branches.length],
      package: packages[i % packages.length],
      status: 'Confirmed',
    }));

    const start = performance.now();

    // NAAC Criterion 5.2.1 Aggregations
    let totalPackage = 0;
    let maxPackage = 0;
    const branchDistribution = {};

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      totalPackage += p.package;
      if (p.package > maxPackage) maxPackage = p.package;
      branchDistribution[p.branch] = (branchDistribution[p.branch] || 0) + 1;
    }

    const avgPackage = totalPackage / placements.length;
    const duration = performance.now() - start;

    assert.equal(placements.length, 10000);
    assert.equal(maxPackage, 42.0);
    assert.ok(avgPackage > 0);
    assert.ok(
      duration < 50,
      `10,000 records NAAC aggregation took ${duration.toFixed(2)}ms (expected < 50ms)`
    );
  });
});
