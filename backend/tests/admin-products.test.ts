import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const { update, create } = vi.hoisted(() => ({
  update: vi.fn(async ({ data }: any) => ({ id: 'milk-500', ...data })),
  create: vi.fn(async ({ data }: any) => ({ id: 'new', ...data })),
}));
vi.mock('../src/db.js', () => ({
  db: {
    user: { findUnique: async () => ({ id: 'admin-1', role: 'ADMIN' }) },
    product: { findUnique: async ({ where }: any) => (where.id === 'milk-500' ? { id: 'milk-500' } : null), update, create, aggregate: async () => ({ _max: { sortOrder: 7 } }) },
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

const send = (method: string, path: string, body: object) =>
  fetch(url + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken('admin-1')}` },
    body: JSON.stringify(body),
  });

test('changing the price changes nothing else', async () => {
  expect((await send('PUT', '/admin/products/milk-500', { pricePaise: 6500 })).status).toBe(200);
  expect(update).toHaveBeenCalledWith({ where: { id: 'milk-500' }, data: { pricePaise: 6500 } });
});

test('switching a product off', async () => {
  await send('PUT', '/admin/products/milk-500', { active: false });
  expect(update).toHaveBeenCalledWith({ where: { id: 'milk-500' }, data: { active: false } });
});

test('a new product goes to the end of the catalogue, active', async () => {
  const response = await send('POST', '/admin/products', { name: 'Buttermilk', unit: '500 ml', pricePaise: 3000, imageUrl: 'curd' });
  expect(response.status).toBe(201);
  expect(create).toHaveBeenCalledWith({
    data: { name: 'Buttermilk', unit: '500 ml', pricePaise: 3000, imageUrl: 'curd', description: '', highlights: [], photoUrl: null, active: true, sortOrder: 8 },
  });
});

test('bad prices and unknown products are refused', async () => {
  expect((await send('PUT', '/admin/products/milk-500', { pricePaise: 0 })).status).toBe(400);
  expect((await send('PUT', '/admin/products/milk-500', { pricePaise: 60.5 })).status).toBe(400);
  expect((await send('PUT', '/admin/products/nope', { pricePaise: 6000 })).status).toBe(404);
  expect(update).not.toHaveBeenCalled();
});

test('a product photo must be one uploaded here', async () => {
  expect((await send('PUT', '/admin/products/milk-500', { photoUrl: '/images/cmxabcdefghijklmnopqrstu' })).status).toBe(200);
  expect((await send('PUT', '/admin/products/milk-500', { photoUrl: 'https://evil.example.com/x.png' })).status).toBe(400);
  expect((await send('PUT', '/admin/products/milk-500', { photoUrl: null })).status).toBe(200);
});
