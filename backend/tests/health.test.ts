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
