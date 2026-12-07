import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';

const { users, account } = vi.hoisted(() => ({
  users: [] as any[],
  account: { current: { googleId: 'g-1', email: 'asha@gmail.com', name: 'Asha G' } },
}));
// The token check itself is tested in google.test.ts; here Google "says" whatever `account` holds.
vi.mock('../src/auth/google.js', () => ({ verifyGoogleIdToken: async () => account.current }));
const find = (where: any) => users.find((u) => Object.entries(where).every(([k, v]) => u[k] === v)) ?? null;
vi.mock('../src/db.js', () => ({
  db: {
    user: {
      findUnique: async ({ where }: any) => find(where),
      update: async ({ where, data }: any) => Object.assign(find(where), data),
      create: async ({ data }: any) => {
        const { customer: _c, ...fields } = data;
        const user = { id: `user-${users.length + 1}`, phone: null, passwordHash: null, role: 'CUSTOMER', ...fields };
        users.push(user);
        return user;
      },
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
beforeEach(() => {
  users.length = 0;
  users.push({ id: 'admin-1', phone: '9000000001', email: 'admin@worlidairy.test', googleId: null, passwordHash: null, name: 'Dairy Admin', role: 'ADMIN' });
});

const google = async () => {
  const response = await fetch(`${url}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: 'x'.repeat(40) }),
  });
  return (await response.json()).user;
};

test('a new Google account becomes a customer named from Google, and comes back to the same user', async () => {
  const first = await google();
  expect(first).toMatchObject({ role: 'CUSTOMER', email: 'asha@gmail.com', name: 'Asha G', hasGoogle: true, phone: null });
  expect((await google()).id).toBe(first.id);
  expect(users).toHaveLength(2);
});

test('a Google account with the email already on a staff account signs in to that account', async () => {
  account.current = { googleId: 'g-admin', email: 'admin@worlidairy.test', name: 'Someone' };
  expect(await google()).toMatchObject({ id: 'admin-1', role: 'ADMIN', name: 'Dairy Admin' });
  expect(users).toHaveLength(1);
  expect(users[0].googleId).toBe('g-admin');
});
