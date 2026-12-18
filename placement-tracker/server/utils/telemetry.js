const startedAt = Date.now();
const MAX_LATENCY_SAMPLES = 200;

const state = {
  totalRequests: 0,
  status2xx: 0,
  status4xx: 0,
  status5xx: 0,
  flashDrive409Conflicts: 0,
  hrShortlistsSubmitted: 0,
  bulkStudentsImported: 0,
  latenciesMs: [],
};

/**
 * Escapes user-supplied search queries before passing to MongoDB $regex
 * so special characters like "C++" or "(" never trigger SyntaxError or ReDoS.
 */
function escapeRegex(input = '') {
  return String(input || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function recordRequest(durationMs = 0, statusCode = 200) {
  state.totalRequests += 1;
  if (statusCode >= 500) state.status5xx += 1;
  else if (statusCode >= 400) state.status4xx += 1;
  else state.status2xx += 1;

  const cleanMs = Math.max(0, Number(durationMs) || 0);
  state.latenciesMs.push(cleanMs);
  if (state.latenciesMs.length > MAX_LATENCY_SAMPLES) {
    state.latenciesMs.shift();
  }
}

function recordFlashConflict() {
  state.flashDrive409Conflicts += 1;
}

function recordHrShortlist() {
  state.hrShortlistsSubmitted += 1;
}

function recordBulkImport(count = 0) {
  state.bulkStudentsImported += Math.max(0, Number(count) || 0);
}

function computePercentile(sortedValues, percentile) {
  if (!sortedValues.length) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedValues.length) - 1)
  );
  return parseFloat(sortedValues[idx].toFixed(2));
}

function getTelemetrySummary(io = null) {
  const sorted = [...state.latenciesMs].sort((a, b) => a - b);
  const avgMs = sorted.length
    ? parseFloat((sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(2))
    : 0;
  const mem = process.memoryUsage();
  return {
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    totalRequests: state.totalRequests,
    statusBuckets: {
      s2xx: state.status2xx,
      s4xx: state.status4xx,
      s5xx: state.status5xx,
    },
    latencyMs: {
      avg: avgMs,
      p50: computePercentile(sorted, 50),
      p95: computePercentile(sorted, 95),
    },
    businessCounters: {
      flashDrive409Conflicts: state.flashDrive409Conflicts,
      hrShortlistsSubmitted: state.hrShortlistsSubmitted,
      bulkStudentsImported: state.bulkStudentsImported,
    },
    activeWebSockets: io?.engine?.clientsCount || 0,
    memoryMB: {
      rss: Math.round(mem.rss / (1024 * 1024)),
      heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
    },
  };
}

function renderPrometheusMetrics(io = null) {
  const s = getTelemetrySummary(io);
  return [
    '# HELP placetrack_uptime_seconds Process uptime in seconds',
    '# TYPE placetrack_uptime_seconds gauge',
    `placetrack_uptime_seconds ${s.uptimeSeconds}`,
    '# HELP placetrack_http_requests_total Total HTTP API requests served',
    '# TYPE placetrack_http_requests_total counter',
    `placetrack_http_requests_total{class="2xx"} ${s.statusBuckets.s2xx}`,
    `placetrack_http_requests_total{class="4xx"} ${s.statusBuckets.s4xx}`,
    `placetrack_http_requests_total{class="5xx"} ${s.statusBuckets.s5xx}`,
    '# HELP placetrack_http_latency_p95_ms Rolling p95 API latency in milliseconds',
    '# TYPE placetrack_http_latency_p95_ms gauge',
    `placetrack_http_latency_p95_ms ${s.latencyMs.p95}`,
    '# HELP placetrack_flash_drive_conflicts_total Flash drive 409 slot-full rejections',
    '# TYPE placetrack_flash_drive_conflicts_total counter',
    `placetrack_flash_drive_conflicts_total ${s.businessCounters.flashDrive409Conflicts}`,
    '# HELP placetrack_websocket_connections Active Socket.IO client connections',
    '# TYPE placetrack_websocket_connections gauge',
    `placetrack_websocket_connections ${s.activeWebSockets}`,
    '# HELP placetrack_memory_heap_mb Process heap memory usage in MB',
    '# TYPE placetrack_memory_heap_mb gauge',
    `placetrack_memory_heap_mb ${s.memoryMB.heapUsed}`,
  ].join('\n') + '\n';
}

module.exports = {
  escapeRegex,
  recordRequest,
  recordFlashConflict,
  recordHrShortlist,
  recordBulkImport,
  getTelemetrySummary,
  renderPrometheusMetrics,
};
