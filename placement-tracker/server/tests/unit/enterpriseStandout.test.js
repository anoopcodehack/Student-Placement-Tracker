const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const {
  escapeRegex,
  recordRequest,
  recordFlashConflict,
  getTelemetrySummary,
  renderPrometheusMetrics,
} = require('../../utils/telemetry');
const { parseRollNoInput, verifyHrMagicToken } = require('../../routes/hrPortal');
const { simulateEligibilityImpact } = require('../../routes/eligibility');

describe('Production Hardening, Telemetry, HR Portal & What-If Simulator', () => {
  describe('Regex Injection Defense (escapeRegex)', () => {
    it('escapes regex metacharacters like C++, (cs), [2027] safely', () => {
      assert.equal(escapeRegex('C++'), 'C\\+\\+');
      assert.equal(escapeRegex('4SF(21)*?[CS]'), '4SF\\(21\\)\\*\\?\\[CS\\]');
      assert.doesNotThrow(() => new RegExp(escapeRegex('C++ (a+)+ [unclosed'), 'i'));
    });
  });

  describe('Observability Telemetry & Prometheus Metrics', () => {
    it('records latencies, status buckets, flash conflicts, and formats Prometheus output', () => {
      recordRequest(12.5, 200);
      recordRequest(48.0, 201);
      recordRequest(18.0, 409);
      recordFlashConflict();

      const summary = getTelemetrySummary({ engine: { clientsCount: 7 } });
      assert.ok(summary.totalRequests >= 3);
      assert.ok(summary.latencyMs.p95 >= summary.latencyMs.p50);
      assert.equal(summary.activeWebSockets, 7);
      assert.ok(summary.businessCounters.flashDrive409Conflicts >= 1);

      const promText = renderPrometheusMetrics({ engine: { clientsCount: 7 } });
      assert.match(promText, /placetrack_http_requests_total\{class="2xx"\}/);
      assert.match(promText, /placetrack_http_latency_p95_ms/);
      assert.match(promText, /placetrack_websocket_connections 7/);
    });
  });

  describe('Zero-Trust HR Magic-Link Token & USN Parsing', () => {
    it('normalizes comma, newline, and space separated Roll Numbers without duplicates', () => {
      const rolls = parseRollNoInput('4sf21cs088, 4SF21CS102\n4sf21cs088; 4SF21IS014');
      assert.deepEqual(rolls, ['4SF21CS088', '4SF21CS102', '4SF21IS014']);
    });

    it('accepts valid hr_shortlist HS256 capability token and rejects wrong scope', () => {
      const secret = process.env.HR_PORTAL_SECRET || process.env.JWT_SECRET || 'fallback_secret';
      const validTok = jwt.sign(
        { scope: 'hr_shortlist', companyId: '507f1f77bcf86cd799439011', roundLabel: 'Round 2' },
        secret,
        { algorithm: 'HS256', expiresIn: '1h' }
      );
      const decoded = verifyHrMagicToken(validTok);
      assert.equal(decoded.companyId, '507f1f77bcf86cd799439011');

      const wrongScopeTok = jwt.sign(
        { scope: 'admin_override', companyId: '507f1f77bcf86cd799439011' },
        secret,
        { algorithm: 'HS256', expiresIn: '1h' }
      );
      assert.throws(() => verifyHrMagicToken(wrongScopeTok), /Invalid capability scope/);
    });
  });

  describe('What-If Counterfactual Eligibility Simulator', () => {
    it('computes newly unlocked drives and max package when CGPA increases and backlog is cleared', () => {
      const drives = [
        {
          _id: '1',
          name: 'Infosys',
          packageRange: { min: 4.5, max: 6.5 },
          eligibilityCriteria: { minCGPA: 6.0, maxBacklogs: 1, branches: ['CSE'] },
        },
        {
          _id: '2',
          name: 'Amazon',
          packageRange: { min: 16, max: 24 },
          eligibilityCriteria: { minCGPA: 8.0, maxBacklogs: 0, branches: ['CSE'] },
        },
      ];

      const sim = simulateEligibilityImpact(
        { cgpa: 7.4, backlogs: 1, branch: 'CSE', isPlaced: false },
        { cgpa: 8.2, backlogs: 0 },
        drives
      );

      assert.equal(sim.currentEligibleCount, 1);
      assert.equal(sim.simulatedEligibleCount, 2);
      assert.equal(sim.newlyUnlockedCount, 1);
      assert.equal(sim.newlyUnlockedDrives[0].name, 'Amazon');
      assert.equal(sim.maxPackageUnlocked, 24);
    });
  });
});
