import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const { adjust, createUser, users, tx } = vi.hoisted(() => {
  const users: Record<string, any> = {
    'admin-1': { id: 'admin-1', role: 'ADMIN', name: 'Dairy Admin' },
    'rider-1': { id: 'rider-1', role: 'RIDER', name: 'Ravi', phone: '9000000011' },
    'cust-1': { id: 'cust-1', role: 'CUSTOMER', name: 'Asha', phone: '9000000101' },
  };
  const tx = {
    customer: { update: vi.fn(async () => ({})), aggregate: async () => ({ _max: { routeOrder: 10 } }) },
    delivery: { updateMany: vi.fn(async () => ({ count: 1 })) },
  };
  return {
    users,
    tx,
    adjust: vi.fn(async () => ({ balancePaise: 5000, duplicate: false })),
    createUser: vi.fn(async ({ data }: any) => ({ id: 'rider-new', ...data })),
  };
});
vi.mock('../src/wallet/adjust.js', () => ({ adjustWallet: adjust }));
vi.mock('../src/db.js', () => ({
  db: {
    user: {
      findUnique: async ({ where }: any) => (where.id ? users[where.id] : Object.values(users).find((u) => u.phone === where.phone)) ?? null,
      create: createUser,
    },
    customer: {
      findUnique: async ({ where }: any) => (where.userId === 'cust-1' ? { userId: 'cust-1', riderId: null, routeOrder: 0 } : null),
      findMany: async () => [{ userId: 'cust-1' }, { userId: 'cust-2' }],
    },
    $transaction: async (fn: any) => fn(tx),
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
  vi.clearAllMocks();
});

const send = (method: string, path: string, body: object, as = 'admin-1') =>
  fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken(as)}` },
    body: JSON.stringify(body),
  });

test('a wallet adjustment needs a reason', async () => {
  const response = await send('POST', '/admin/customers/cust-1/wallet', { amountPaise: 5000, reason: ' ', requestId: 'request-1' });
  expect(response.status).toBe(400);
  expect(adjust).not.toHaveBeenCalled();
});

test('a wallet adjustment with a reason is applied under the admin’s name', async () => {
  const response = await send('POST', '/admin/customers/cust-1/wallet', { amountPaise: -5000, reason: 'Paid twice by mistake', requestId: 'request-2' });
  expect(response.status).toBe(200);
  expect(adjust).toHaveBeenCalledWith({ customerId: 'cust-1', adminName: 'Dairy Admin', amountPaise: -5000, reason: 'Paid twice by mistake', requestId: 'request-2' });
});

test('only an admin can adjust a wallet', async () => {
  expect((await send('POST', '/admin/customers/cust-1/wallet', { amountPaise: 5000, reason: 'Free money', requestId: 'request-3' }, 'cust-1')).status).toBe(403);
  expect(adjust).not.toHaveBeenCalled();
});

test('assigning a rider puts the customer at the end of the route and moves their open stops', async () => {
  const response = await send('PUT', '/admin/customers/cust-1/rider', { riderId: 'rider-1' });
  expect(await response.json()).toEqual({ riderId: 'rider-1', routeOrder: 11 });
  expect(tx.customer.update).toHaveBeenCalledWith({ where: { userId: 'cust-1' }, data: { riderId: 'rider-1', routeOrder: 11 } });
  expect(tx.delivery.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: expect.objectContaining({ customerId: 'cust-1', status: 'PENDING' }), data: { riderId: 'rider-1', routeOrder: 11 } }),
  );
});

test('a customer cannot be assigned to someone who is not a rider', async () => {
  expect((await send('PUT', '/admin/customers/cust-1/rider', { riderId: 'admin-1' })).status).toBe(404);
});

test('a reorder that does not match the current route is refused', async () => {
  expect((await send('PUT', '/admin/riders/rider-1/order', { customerIds: ['cust-1'] })).status).toBe(409);
  expect((await send('PUT', '/admin/riders/rider-1/order', { customerIds: ['cust-2', 'cust-1'] })).status).toBe(200);
});

test('a rider cannot be added with a number that is already in use', async () => {
  const response = await send('POST', '/admin/riders', { name: 'New Rider', phone: '+91 90000 00101' });
  expect(response.status).toBe(409);
  expect((await send('POST', '/admin/riders', { name: 'New Rider', phone: '98765 43210' })).status).toBe(201);
  expect(createUser).toHaveBeenCalledWith({ data: { name: 'New Rider', phone: '9876543210', role: 'RIDER' } });
});
