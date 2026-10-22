import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Load profile for the REPLOOP API server.
 *
 * That server only does two things: answer health checks and proxy the AI
 * Coach to Gemini. Cloud sync is NOT here — it goes straight to Supabase from
 * the device (src/sync/supabaseBackend.ts), so load-test that separately if
 * you need to.
 *
 * Run:  k6 run k6/api_load_test.js
 *       API_BASE_URL=https://your-api k6 run k6/api_load_test.js
 *       COACH_LOAD=1 k6 run k6/api_load_test.js   # include the Gemini proxy
 *
 * COACH_LOAD is off by default: every Coach call spends real money and hits a
 * rate-limited upstream, so a 50-VU run against /v1/chat measures Gemini's
 * quota rather than this server.
 */

const BASE_URL = (__ENV.API_BASE_URL || 'http://localhost:3000') + '/v1';
const COACH_LOAD = (__ENV.COACH_LOAD || '0') === '1';
const COACH_AUTH_TOKEN = (__ENV.COACH_AUTH_TOKEN || '').trim();

if (COACH_LOAD && !COACH_AUTH_TOKEN) {
  throw new Error('Set COACH_AUTH_TOKEN to a valid Supabase access token when COACH_LOAD=1.');
}

export const options = {
  stages: [
    { duration: '30s', target: 50 }, // Ramp up
    { duration: '1m', target: 50 }, // Steady
    { duration: '20s', target: 0 }, // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  // 1. Liveness — the endpoint the runbook's probes and uptime checks hit.
  const live = http.get(`${BASE_URL}/health/live`);
  check(live, {
    'live status 200': (r) => r.status === 200,
    'live body has status': (r) => r.json('status') === 'live',
  });

  // 2. Readiness — also reports whether the Gemini key is present, so a
  //    misconfigured deploy shows up here instead of as a user-facing error.
  const ready = http.get(`${BASE_URL}/health/ready`);
  check(ready, {
    'ready status 200': (r) => r.status === 200,
    'ready body has status': (r) => r.json('status') === 'ready',
  });

  // 3. Request validation must reject bad input cheaply, without ever
  //    reaching Gemini.
  const bad = http.post(`${BASE_URL}/chat`, JSON.stringify({ messages: [] }), {
    headers: { 'Content-Type': 'application/json' },
  });
  check(bad, {
    'chat rejects empty messages with 400': (r) => r.status === 400,
    'chat rejection names the error': (r) => r.json('error.code') === 'INVALID_MESSAGES',
  });

  // 4. Optional: a real Coach round-trip.
  if (COACH_LOAD) {
    const chat = http.post(
      `${BASE_URL}/chat`,
      JSON.stringify({ messages: [{ role: 'user', content: 'How many protein sources should I eat?' }] }),
      { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${COACH_AUTH_TOKEN}` } }
    );
    check(chat, {
      'coach status 200': (r) => r.status === 200,
      'coach returned content': (r) => typeof r.json('content') === 'string',
    });
  }

  sleep(1);
}
