/**
 * Business logic helper for evaluating student eligibility against company drive criteria.
 */

function evaluateEligibility(student, company) {
  if (!student) {
    return {
      isEligible: false,
      checks: [
        {
          type: 'profile',
          rule: 'Student Profile',
          passed: false,
          detail: 'Complete your student profile to verify eligibility'
        }
      ]
    };
  }

  const crit = (company && company.eligibilityCriteria) ? company.eligibilityCriteria : (company || {});
  const minCGPA = crit.minCGPA != null ? Number(crit.minCGPA) : 0;
  const maxBacklogs = crit.maxBacklogs != null ? Number(crit.maxBacklogs) : 0;
  const eligibleBranches = Array.isArray(crit.branches) ? crit.branches : [];

  const studentCGPA = student.cgpa != null ? Number(student.cgpa) : 0;
  const studentBacklogs = student.backlogs != null ? Number(student.backlogs) : 0;
  const studentBranch = (student.branch || '').trim();

  const cgpaPassed = studentCGPA >= minCGPA;
  const backlogsPassed = studentBacklogs <= maxBacklogs;
  const branchPassed = eligibleBranches.length === 0 || eligibleBranches.includes(studentBranch);
  const unplacedPassed = !student.isPlaced;

  const checks = [
    {
      type: 'cgpa',
      rule: `CGPA ≥ ${minCGPA}`,
      passed: cgpaPassed,
      required: minCGPA,
      studentValue: studentCGPA,
      reason: cgpaPassed
        ? `CGPA ${studentCGPA} meets requirement`
        : `CGPA ${studentCGPA} is below required ${minCGPA}`
    },
    {
      type: 'backlogs',
      rule: `Max Backlogs ≤ ${maxBacklogs}`,
      passed: backlogsPassed,
      required: maxBacklogs,
      studentValue: studentBacklogs,
      reason: backlogsPassed
        ? `${studentBacklogs} backlogs (acceptable)`
        : `${studentBacklogs} active backlogs exceed maximum allowed (${maxBacklogs})`
    },
    {
      type: 'branch',
      rule: eligibleBranches.length > 0 ? `Branches: ${eligibleBranches.join(', ')}` : 'All Branches Eligible',
      passed: branchPassed,
      required: eligibleBranches.length > 0 ? eligibleBranches.join(', ') : 'All',
      studentValue: studentBranch,
      reason: branchPassed
        ? `Branch ${studentBranch} is eligible`
        : `Branch ${studentBranch} is not in eligible list`
    },
    {
      type: 'placement_status',
      rule: 'Unplaced Status',
      passed: unplacedPassed,
      required: 'Unplaced',
      studentValue: student.isPlaced ? 'Placed' : 'Unplaced',
      reason: unplacedPassed
        ? 'Student is eligible to seek placement'
        : 'Already marked placed'
    }
  ];

  const isEligible = checks.every(c => c.passed);

  return { isEligible, checks };
}

module.exports = {
  evaluateEligibility,
};
