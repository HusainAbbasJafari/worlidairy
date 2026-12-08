import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const stored = {
  id: 'bonus',
  name: '₹100 bonus on ₹2,000',
  type: 'RECHARGE_BONUS',
  valuePaise: 100_00,
  minRechargePaise: 2000_00,
  productId: null,
  days: null,
  newCustomersOnly: false,
  startDate: new Date('2026-12-01'),
  endDate: new Date('2026-12-31'),
  usageLimit: 2,
  active: true,
  createdAt: new Date('2026-12-01'),
};

const { update, create, uses } = vi.hoisted(() => ({
  update: vi.fn(async ({ data }: any) => ({ id: 'bonus', ...data })),
  create: vi.fn(async ({ data }: any) => ({ id: 'new', ...data })),
  uses: { count: 0 },
}));
vi.mock('../src/db.js', () => ({
  db: {
    user: { findUnique: async () => ({ id: 'admin-1', role: 'ADMIN' }) },
    product: { findUnique: async ({ where }: any) => (where.id === 'milk-500' ? { id: 'milk-500' } : null) },
    offer: {
      findUnique: async ({ where }: any) => (where.id === 'bonus' ? { ...stored } : null),
      findMany: async () => [{ ...stored, product: null }],
      create,
      update,
    },
    offerRedemption: {
      count: async () => uses.count,
      groupBy: async ({ by }: any) =>
        by.includes('customerId')
          ? [
              { offerId: 'bonus', customerId: 'a' },
              { offerId: 'bonus', customerId: 'b' },
            ]
          : [{ offerId: 'bonus', _count: { _all: 3 }, _sum: { discountPaise: 300_00 } }],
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
  vi.clearAllMocks();
  uses.count = 0;
});

const send = (method: string, path: string, body?: object) =>
  fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken('admin-1')}` },
    body: body && JSON.stringify(body),
  });

test('each offer shows how many customers used it and the total discount given', async () => {
  const { offers } = await (await send('GET', '/admin/offers')).json();
  expect(offers[0]).toMatchObject({ id: 'bonus', uses: 3, customersUsed: 2, totalDiscountPaise: 300_00, startDate: '2026-12-01' });
});

test('an intro-price offer is created with its product and days, and no recharge minimum', async () => {
  const response = await send('POST', '/admin/offers', {
    name: 'Welcome week',
    type: 'INTRO_PRICE',
    valuePaise: 100,
    minRechargePaise: 2000_00,
    productId: 'milk-500',
    days: 7,
    newCustomersOnly: true,
    startDate: '2026-12-10',
    endDate: '2027-01-10',
  });
  expect(response.status).toBe(201);
  expect(create).toHaveBeenCalledWith({
    data: expect.objectContaining({ type: 'INTRO_PRICE', productId: 'milk-500', days: 7, minRechargePaise: null, usageLimit: 1, active: true }),
  });
});

test('an offer missing what its type needs is refused', async () => {
  const base = { name: 'Bad offer', valuePaise: 100, startDate: '2026-12-10', endDate: '2026-12-20' };
  expect((await send('POST', '/admin/offers', { ...base, type: 'INTRO_PRICE', days: 7 })).status).toBe(400);
  expect((await send('POST', '/admin/offers', { ...base, type: 'RECHARGE_BONUS' })).status).toBe(400);
  expect((await send('POST', '/admin/offers', { ...base, type: 'RECHARGE_BONUS', minRechargePaise: 500_00, startDate: '2026-12-30' })).status).toBe(400);
  expect((await send('POST', '/admin/offers', { ...base, type: 'INTRO_PRICE', productId: 'nope', days: 7 })).status).toBe(400);
  expect(create).not.toHaveBeenCalled();
});

test('switching an offer off changes only that', async () => {
  expect((await send('PUT', '/admin/offers/bonus', { active: false })).status).toBe(200);
  expect(update).toHaveBeenCalledWith({ where: { id: 'bonus' }, data: expect.objectContaining({ active: false, valuePaise: 100_00, usageLimit: 2 }) });
});

test('rescheduling is checked against the stored dates', async () => {
  expect((await send('PUT', '/admin/offers/bonus', { endDate: '2026-11-30' })).status).toBe(400);
  expect((await send('PUT', '/admin/offers/bonus', { endDate: '2027-01-31' })).status).toBe(200);
  expect(update).toHaveBeenCalledWith({ where: { id: 'bonus' }, data: expect.objectContaining({ endDate: new Date('2027-01-31') }) });
});

test('a used offer cannot change type', async () => {
  uses.count = 1;
  const response = await send('PUT', '/admin/offers/bonus', { type: 'INTRO_PRICE', productId: 'milk-500', days: 7 });
  expect(response.status).toBe(409);
  expect(update).not.toHaveBeenCalled();
});

test('an unknown offer is a 404', async () => {
  expect((await send('PUT', '/admin/offers/nope', { active: false })).status).toBe(404);
});
