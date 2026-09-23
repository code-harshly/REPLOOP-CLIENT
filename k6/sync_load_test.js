import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 50 },  // Ramp up to 50 virtual users
    { duration: '1m', target: 50 },   // Steady load
    { duration: '20s', target: 0 },   // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests must complete below 500ms
    http_req_failed: ['rate<0.01'],   // Error rate below 1%
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:3000/v1';

export default function () {
  // 1. Check health
  const healthRes = http.get(`${BASE_URL}/health/live`);
  check(healthRes, { 'health status 200': (r) => r.status === 200 });

  // 2. Query food search
  const foodsRes = http.get(`${BASE_URL}/foods/search?q=chicken`);
  check(foodsRes, { 'foods status 200': (r) => r.status === 200 });

  // 3. Test sync push batch
  const payload = JSON.stringify({
    mutations: [
      {
        mutationId: `k6_${__VU}_${__ITER}_${Date.now()}`,
        entity: 'logged_sets',
        entityId: `set_k6_${__VU}_${__ITER}`,
        op: 'insert',
        payload: {
          sessionId: 'session_load_test',
          exerciseId: 'barbell_bench_press',
          weightKg: 100,
          reps: 5,
          type: 'working',
        },
      },
    ],
  });

  const pushRes = http.post(`${BASE_URL}/sync/push`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  check(pushRes, { 'sync push status 200': (r) => r.status === 200 });

  // 4. Test sync pull
  const pullRes = http.get(`${BASE_URL}/sync/pull?cursor=0&limit=50`);
  check(pullRes, { 'sync pull status 200': (r) => r.status === 200 });

  sleep(1);
}
