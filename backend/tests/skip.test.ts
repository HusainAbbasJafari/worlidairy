import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const createPause = vi.fn();
vi.mock('../src/db.js', () => ({
  db: {
    user: { findUnique: async () => ({ id: 'cust-1', role: 'CUSTOMER' }) },
    settings: { upsert: async () => ({ cutoffTime: '20:00', lockoutTime: '07:00' }) },
    subscription: { findFirst: async () => ({ id: 'sub-1' }) },
    pause: { create: (args: unknown) => createPause(args) },
  },
}));

let server: Server;
let url: string;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-07T20:05:00+05:30')); // five minutes after the cutoff
  server = createApp().listen(0);
  await once(server, 'listening');
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  vi.useRealTimers();
});

const skip = (day: string) =>
  fetch(`${url}/customer/subscriptions/sub-1/pauses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken('cust-1')}` },
    body: JSON.stringify({ fromDate: day, toDate: day }),
  });

test('skipping tomorrow after the cutoff is refused and says which day is open', async () => {
  const response = await skip('2026-12-08');
  expect(response.status).toBe(409);
  expect(((await response.json()) as { error: string }).error).toContain('2026-12-09');
  expect(createPause).not.toHaveBeenCalled();
});

test('the day after tomorrow can still be skipped', async () => {
  expect((await skip('2026-12-09')).status).toBe(201);
  expect(createPause).toHaveBeenCalledOnce();
});
