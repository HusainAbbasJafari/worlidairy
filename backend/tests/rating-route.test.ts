import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

// cust-1 has had milk delivered, but never ghee.
const findDelivered = vi.fn(async ({ where }: { where: { productId: string } }) => (where.productId === 'milk-500' ? { id: 'item-1' } : null));
const upsertRating = vi.fn(async () => ({}));
vi.mock('../src/db.js', () => ({
  db: {
    user: { findUnique: async () => ({ id: 'cust-1', role: 'CUSTOMER' }) },
    deliveryItem: { findFirst: (args: { where: { productId: string } }) => findDelivered(args) },
    productRating: { upsert: () => upsertRating() },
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
beforeEach(() => upsertRating.mockClear());

const rate = (productId: string, stars: number) =>
  fetch(`${url}/customer/ratings/${productId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken('cust-1')}` },
    body: JSON.stringify({ stars }),
  });

test('a delivered product can be rated', async () => {
  expect((await rate('milk-500', 5)).status).toBe(200);
  expect(upsertRating).toHaveBeenCalledOnce();
});

test('a product never delivered to the customer cannot be rated', async () => {
  const response = await rate('ghee-400', 5);
  expect(response.status).toBe(403);
  expect(upsertRating).not.toHaveBeenCalled();
});

test('stars must be 1 to 5', async () => {
  expect((await rate('milk-500', 6)).status).toBe(400);
  expect((await rate('milk-500', 0)).status).toBe(400);
  expect(upsertRating).not.toHaveBeenCalled();
});
