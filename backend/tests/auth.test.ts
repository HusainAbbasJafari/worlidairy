import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { normalizePhone } from '../src/auth/phone.js';

// A stand-in for the database with one admin in it.
const admin = { id: 'admin-1', phone: '9000000001', name: 'Dairy Admin', role: 'ADMIN' };
vi.mock('../src/db.js', () => ({
  db: {
    user: {
      upsert: async () => admin,
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === admin.id ? admin : null),
    },
  },
}));

let server: Server;
let url: string;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  server = createApp().listen(0);
  await once(server, 'listening');
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

const verify = (body: object) =>
  fetch(`${url}/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('sign-in', () => {
  test('normalises Indian mobile numbers', () => {
    expect(normalizePhone('+91 90000 00001')).toBe('9000000001');
    expect(normalizePhone('09000000001')).toBe('9000000001');
    expect(normalizePhone('12345')).toBeNull();
  });

  test('rejects a wrong code and a bad number', async () => {
    expect((await verify({ phone: '9000000001', otp: '000000' })).status).toBe(401);
    expect((await verify({ phone: '123', otp: '123456' })).status).toBe(400);
  });

  test('the right code gives a token that opens /me', async () => {
    const { token } = (await (await verify({ phone: '9000000001', otp: '123456' })).json()) as { token: string };
    const me = await fetch(`${url}/me`, { headers: { Authorization: `Bearer ${token}` } });
    expect(await me.json()).toMatchObject({ user: { role: 'ADMIN' } });
  });

  test('/me refuses a missing or forged token', async () => {
    expect((await fetch(`${url}/me`)).status).toBe(401);
    expect((await fetch(`${url}/me`, { headers: { Authorization: 'Bearer nonsense' } })).status).toBe(401);
  });
});

describe('wrong codes', () => {
  test('after 5 wrong codes the number is paused, even for the right code; other numbers are not', async () => {
    for (let i = 0; i < 5; i++) expect((await verify({ phone: '9000000077', otp: '000000' })).status).toBe(401);
    const blocked = await verify({ phone: '9000000077', otp: '123456' });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error).toMatch(/Too many wrong tries\. Try again in 15 minutes/);
    expect((await verify({ phone: '9000000001', otp: '123456' })).status).toBe(200);
  });
});
