import autocannon from 'autocannon';

const BASE_URL = process.env.API_URL ?? 'http://localhost:4000';
const DURATION_SEC = Number(process.env.DURATION_SEC ?? 10);
const CONNECTIONS = Number(process.env.CONNECTIONS ?? 25);

async function getBenchToken(): Promise<string> {
  const email = `loadbench-${Date.now()}@apexlob.dev`;
  const password = 'bench-password-123';

  const res = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Load Tester', email, password }),
  });

  if (!res.ok) {
    throw new Error(`Failed to register bench user: ${res.status} ${await res.text()}`);
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function main() {
  console.log(`=== API Load Test against ${BASE_URL}/orders ===`);
  const token = await getBenchToken();

  let seq = 0;
  const result = await autocannon({
    url: `${BASE_URL}/orders`,
    connections: CONNECTIONS,
    duration: DURATION_SEC,
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    setupClient(client) {
      client.on('headers', () => {});
    },
    requests: [
      {
        method: 'POST',
        path: '/orders',
        setupRequest(req) {
          seq++;
          const side = seq % 2 === 0 ? 'BUY' : 'SELL';
          const price = 1500 + (seq % 20);
          req.body = JSON.stringify({
            symbol: 'INFY',
            side,
            type: 'LIMIT',
            price,
            qty: 10,
          });
          return req;
        },
      },
    ],
  });

  console.log('\n--- Summary ---');
  console.log(`Requests/sec (avg): ${result.requests.average}`);
  console.log(`Total 2xx responses: ${result['2xx']}`);
  console.log(`Non-2xx responses: ${result.non2xx}`);
  console.log(`Latency p50 (ms): ${result.latency.p50}`);
  console.log(`Latency p99 (ms): ${result.latency.p99}`);
  console.log(`Throughput (MB/s): ${(result.throughput.average / (1024 * 1024)).toFixed(2)}`);
}

main().catch((err) => {
  console.error('[api-bench]', err);
  process.exit(1);
});
