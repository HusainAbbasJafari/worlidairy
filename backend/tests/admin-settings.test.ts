import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const { saveSettings, users } = vi.hoisted(() => ({
  saveSettings: vi.fn(async ({ update }: any) => update),
  users: { 'admin-1': 'ADMIN', 'cust-1': 'CUSTOMER', 'rider-1': 'RIDER' } as Record<string, string>,
}));
vi.mock('../src/db.js', () => ({
  db: {
    user: { findUnique: async ({ where }: any) => ({ id: where.id, role: users[where.id] }) },
    settings: { upsert: saveSettings },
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
  saveSettings.mockClear();
});

const put = (userId: string, body: object) =>
  fetch(`${url}/admin/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createToken(userId)}` },
    body: JSON.stringify(body),
  });

test('the admin can move the cutoff and lockout', async () => {
  const response = await put('admin-1', { cutoffTime: '21:00', lockoutTime: '06:30' });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ cutoffTime: '21:00', lockoutTime: '06:30' });
});

test('customers and riders cannot change settings', async () => {
  expect((await put('cust-1', { cutoffTime: '23:59', lockoutTime: '06:30' })).status).toBe(403);
  expect((await put('rider-1', { cutoffTime: '20:00', lockoutTime: '11:00' })).status).toBe(403);
  expect(saveSettings).not.toHaveBeenCalled();
});

test('times that make no sense are refused', async () => {
  const response = await put('admin-1', { cutoffTime: '06:00', lockoutTime: '07:00' });
  expect(response.status).toBe(400);
  expect((await response.json()).error).toMatch(/earlier/);
  expect(saveSettings).not.toHaveBeenCalled();
});

test('new times apply to the very next request, without reading them again', async () => {
  await put('admin-1', { cutoffTime: '21:30', lockoutTime: '06:00' });
  saveSettings.mockClear();
  const response = await fetch(`${url}/admin/settings`, { headers: { Authorization: `Bearer ${createToken('admin-1')}` } });
  expect(await response.json()).toEqual({ cutoffTime: '21:30', lockoutTime: '06:00' });
  expect(saveSettings).not.toHaveBeenCalled();
});
