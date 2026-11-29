const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

/**
 * Pure calculation helpers representing NAAC Criterion 5.2.1 Audit & Placement metrics
 */
function calculatePlacementMetrics(placements = [], totalOutgoing = 0) {
  if (!placements || placements.length === 0) {
    return {
      placedCount: 0,
      totalOutgoing,
      placementRate: 0,
      highestPackage: 0,
      averagePackage: 0,
      medianPackage: 0,
      programDistribution: {},
    };
  }

  const validPlacements = placements.filter(p => p.status === 'Confirmed' || !p.status);
  const packages = validPlacements.map(p => Number(p.package) || 0).sort((a, b) => a - b);
  const sumPackage = packages.reduce((acc, val) => acc + val, 0);

  const highestPackage = packages.length > 0 ? Math.max(...packages) : 0;
  const averagePackage = packages.length > 0 ? Number((sumPackage / packages.length).toFixed(2)) : 0;

  let medianPackage = 0;
  if (packages.length > 0) {
    const mid = Math.floor(packages.length / 2);
    medianPackage = packages.length % 2 !== 0
      ? packages[mid]
      : Number(((packages[mid - 1] + packages[mid]) / 2).toFixed(2));
  }

  const programDistribution = {};
  for (const p of validPlacements) {
    const branch = p.branch || 'Unknown';
    programDistribution[branch] = (programDistribution[branch] || 0) + 1;
  }

  const placementRate = totalOutgoing > 0
    ? Number(((validPlacements.length / totalOutgoing) * 100).toFixed(1))
    : 0;

  return {
    placedCount: validPlacements.length,
    totalOutgoing,
    placementRate,
    highestPackage,
    averagePackage,
    medianPackage,
    programDistribution,
  };
}

describe('Placement & NAAC Criterion 5.2.1 Business Logic Unit Tests', () => {
  const samplePlacements = [
    { student: 's1', branch: 'CSE', package: 12.0, status: 'Confirmed' },
    { student: 's2', branch: 'CSE', package: 18.0, status: 'Confirmed' },
    { student: 's3', branch: 'ECE', package: 8.5, status: 'Confirmed' },
    { student: 's4', branch: 'ME', package: 6.0, status: 'Confirmed' },
    { student: 's5', branch: 'IT', package: 24.0, status: 'Confirmed' },
    { student: 's6', branch: 'CSE', package: 10.0, status: 'Pending' }, // Not yet confirmed
  ];

  it('computes highest, average, and median package correctly for confirmed offers', () => {
    const metrics = calculatePlacementMetrics(samplePlacements, 10);

    assert.equal(metrics.placedCount, 5); // 5 confirmed
    assert.equal(metrics.highestPackage, 24.0);
    // [6.0, 8.5, 12.0, 18.0, 24.0] -> sum = 68.5 / 5 = 13.70
    assert.equal(metrics.averagePackage, 13.70);
    // odd length 5 -> index 2 is 12.0
    assert.equal(metrics.medianPackage, 12.0);
  });

  it('computes even-length median package correctly', () => {
    const fourOffers = [
      { package: 6.0 },
      { package: 10.0 },
      { package: 14.0 },
      { package: 20.0 },
    ];
    const metrics = calculatePlacementMetrics(fourOffers, 4);
    // (10.0 + 14.0) / 2 = 12.0
    assert.equal(metrics.medianPackage, 12.0);
  });

  it('aggregates program/branch distribution accurately for accreditation audit', () => {
    const metrics = calculatePlacementMetrics(samplePlacements, 10);
    assert.deepEqual(metrics.programDistribution, {
      CSE: 2,
      ECE: 1,
      ME: 1,
      IT: 1,
    });
  });

  it('calculates NAAC official placement rate percentage (placed / outgoing cohort * 100)', () => {
    const metrics = calculatePlacementMetrics(samplePlacements, 20); // 5 confirmed out of 20
    assert.equal(metrics.placementRate, 25.0); // (5 / 20) * 100 = 25.0%
  });

  it('safely handles empty placement array and zero cohort without division by zero', () => {
    const metrics = calculatePlacementMetrics([], 0);
    assert.equal(metrics.placedCount, 0);
    assert.equal(metrics.placementRate, 0);
    assert.equal(metrics.highestPackage, 0);
    assert.equal(metrics.averagePackage, 0);
    assert.equal(metrics.medianPackage, 0);
    assert.deepEqual(metrics.programDistribution, {});
  });
});
