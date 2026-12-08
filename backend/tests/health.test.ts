import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, test } from 'vitest';
import { createApp } from '../src/app.js';

test('GET /health responds ok', async () => {
  const server = createApp().listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  const res = await fetch(`http://localhost:${port}/health`);
  expect(await res.json()).toMatchObject({ ok: true });
  server.close();
});

test('an unknown path and an oversized body get JSON errors', async () => {
  const server = createApp().listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  const missing = await fetch(`http://localhost:${port}/no-such-path`);
  expect(missing.status).toBe(404);
  expect(await missing.json()).toEqual({ error: 'Not found.' });

  const big = await fetch(`http://localhost:${port}/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: 'x'.repeat(200_000) }),
  });
  expect(big.status).toBe(413);
  expect((await big.json()).error).toMatch(/too large/);
  server.close();
});

test('answers carry security headers and no Express banner', async () => {
  const server = createApp().listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;

  const res = await fetch(`http://localhost:${port}/no-such-path`);
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('x-frame-options')).toBe('DENY');
  expect(res.headers.get('x-powered-by')).toBeNull();
  server.close();
});

test('the bare address says what this is', async () => {
  const server = createApp().listen(0);
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  expect(await (await fetch(`http://localhost:${port}/`)).json()).toMatchObject({ name: 'Worli Dairy API', ok: true });
  server.close();
});
