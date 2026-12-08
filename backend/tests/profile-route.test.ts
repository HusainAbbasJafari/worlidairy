import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const { update } = vi.hoisted(() => ({ update: vi.fn(async () => ({})) }));
vi.mock('../src/db.js', () => ({
  db: { user: { findUnique: async () => ({ id: 'cust-1', role: 'CUSTOMER', name: 'Asha', phone: '9000000101' }), update } },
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
beforeEach(() => vi.clearAllMocks());

const put = (body: object) =>
  fetch(`${url}/customer/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken('cust-1')}` },
    body: JSON.stringify(body),
  });

const address = { label: 'Home', flat: 'Flat 102', building: 'Sea Breeze Towers', area: 'Worli Sea Face', landmark: '', city: 'Mumbai', state: 'Maharashtra', pincode: '400018' };

test('saving the address stores its parts and the one line riders see', async () => {
  expect((await put({ address: { ...address, latitude: 19.01, longitude: 72.81 } })).status).toBe(200);
  expect(update).toHaveBeenCalledWith({
    where: { id: 'cust-1' },
    data: {
      name: undefined,
      customer: {
        update: expect.objectContaining({
          address: 'Flat 102, Sea Breeze Towers, Worli Sea Face, Mumbai, Maharashtra 400018',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400018',
          latitude: 19.01,
          longitude: 72.81,
          instructions: undefined,
        }),
      },
    },
  });
});

test('saving without a pin keeps the pin there is', async () => {
  await put({ address });
  const saved = (update.mock.calls[0] as any)[0].data.customer.update;
  expect(saved).not.toHaveProperty('latitude');
});

test('the name alone can be saved, leaving the address as it is', async () => {
  await put({ name: 'Asha Mehta' });
  expect(update).toHaveBeenCalledWith({ where: { id: 'cust-1' }, data: { name: 'Asha Mehta', customer: { update: { instructions: undefined } } } });
});

test('an address anywhere in India is saved', async () => {
  expect((await put({ address: { ...address, city: 'Bengaluru', state: 'Karnataka', pincode: '560001' } })).status).toBe(200);
});

test('a bad pincode, or missing parts, is refused', async () => {
  update.mockClear();
  expect((await put({ address: { ...address, pincode: '012345' } })).status).toBe(400);
  expect((await put({ address: { ...address, city: '' } })).status).toBe(400);
  expect((await put({ address: { ...address, flat: '' } })).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});
