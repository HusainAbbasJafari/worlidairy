import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth/password.js';

// A users table in memory, keyed like the real one (id, phone, email unique).
const { users } = vi.hoisted(() => ({ users: [] as any[] }));
const find = (where: any) => users.find((u) => Object.entries(where).every(([k, v]) => u[k] === v)) ?? null;
vi.mock('../src/db.js', () => ({
  db: {
    user: {
      findUnique: async ({ where }: any) => find(where),
      upsert: async ({ where, create }: any) => {
        const found = find(where);
        if (found) return found;
        const { customer: _customer, ...fields } = create;
        const user = { id: `user-${users.length + 1}`, phone: null, email: null, passwordHash: null, googleId: null, role: 'CUSTOMER', ...fields };
        users.push(user);
        return user;
      },
      update: async ({ where, data }: any) => Object.assign(find(where), data),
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
afterAll(() => server.close());
beforeEach(async () => {
  users.length = 0;
  users.push(
    { id: 'rider-1', phone: '9000000011', email: 'ravi@worlidairy.test', passwordHash: await hashPassword('route2024'), googleId: null, name: 'Ravi', role: 'RIDER' },
    { id: 'cust-1', phone: '9000000101', email: null, passwordHash: null, googleId: null, name: 'Asha', role: 'CUSTOMER' },
  );
});

const call = async (path: string, body: object, token?: string, method = 'POST') => {
  const response = await fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
};

test('an email code signs up a new customer, and signs them in next time', async () => {
  const first = await call('/auth/email/verify', { email: ' New@Example.com ', code: '123456' });
  expect(first.status).toBe(200);
  expect(first.body.user).toMatchObject({ role: 'CUSTOMER', email: 'new@example.com', phone: null, hasPassword: false });
  const again = await call('/auth/email/verify', { email: 'new@example.com', code: '123456' });
  expect(again.body.user.id).toBe(first.body.user.id);
});

test('a wrong email code is refused', async () => {
  expect((await call('/auth/email/verify', { email: 'new@example.com', code: '000000' })).status).toBe(401);
  expect(users).toHaveLength(2);
});

test('a rider whose email is on their account signs in as the rider, not a new customer', async () => {
  const result = await call('/auth/email/verify', { email: 'ravi@worlidairy.test', code: '123456' });
  expect(result.body.user).toMatchObject({ id: 'rider-1', role: 'RIDER' });
  expect(users).toHaveLength(2);
});

test('email and password sign in; a wrong password or unknown email gets the same answer', async () => {
  expect((await call('/auth/password', { email: 'ravi@worlidairy.test', password: 'route2024' })).body.user.id).toBe('rider-1');
  const wrong = await call('/auth/password', { email: 'ravi@worlidairy.test', password: 'nope12345' });
  const unknown = await call('/auth/password', { email: 'nobody@example.com', password: 'nope12345' });
  expect(wrong.status).toBe(401);
  expect(unknown).toEqual(wrong);
});

test('a customer adds an email and a password, then signs in with them', async () => {
  const { token } = (await call('/auth/verify-otp', { phone: '9000000101', otp: '123456' })).body;
  expect((await call('/me/password', { password: 'milk1234' }, token, 'PUT')).status).toBe(400); // no email yet
  expect((await call('/me/email', { email: 'asha@example.com', code: '123456' }, token)).body.user.email).toBe('asha@example.com');
  expect((await call('/me/password', { password: 'weak' }, token, 'PUT')).status).toBe(400);
  expect((await call('/me/password', { password: 'milk1234' }, token, 'PUT')).body.user.hasPassword).toBe(true);
  expect((await call('/auth/password', { email: 'asha@example.com', password: 'milk1234' })).body.user.id).toBe('cust-1');
});

test("an email or phone that belongs to someone else can't be added", async () => {
  const { token } = (await call('/auth/verify-otp', { phone: '9000000101', otp: '123456' })).body;
  expect((await call('/me/email', { email: 'ravi@worlidairy.test', code: '123456' }, token)).status).toBe(409);
  expect((await call('/me/phone', { phone: '9000000011', otp: '123456' }, token)).status).toBe(409);
  expect(find({ id: 'rider-1' })).toMatchObject({ email: 'ravi@worlidairy.test', phone: '9000000011' });
});

test('a customer who joined by email adds a verified phone', async () => {
  const { token } = (await call('/auth/email/verify', { email: 'new@example.com', code: '123456' })).body;
  expect((await call('/me/phone', { phone: '98765 43210', otp: '000000' }, token)).status).toBe(401);
  expect((await call('/me/phone', { phone: '98765 43210', otp: '123456' }, token)).body.user.phone).toBe('9876543210');
});
