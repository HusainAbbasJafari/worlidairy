import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { HttpError } from '../src/errors.js';

const { credit } = vi.hoisted(() => ({ credit: vi.fn() }));
vi.mock('../src/db.js', () => ({ db: {} }));
vi.mock('../src/wallet/recharge.js', () => ({ creditRecharge: credit }));

let server: Server;
let url: string;

beforeAll(async () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = 'hook-secret';
  server = createApp().listen(0);
  await once(server, 'listening');
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  credit.mockReset();
  credit.mockResolvedValue({ customerId: 'cust-1', creditedPaise: 50_000, duplicate: false });
});

const captured = JSON.stringify({
  event: 'payment.captured',
  payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 999_999_00 } } },
});
const send = (body: string, signature = createHmac('sha256', 'hook-secret').update(body).digest('hex')) =>
  fetch(`${url}/payments/razorpay/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signature },
    body,
  });

test('a signed payment.captured credits the stored order, not the amount in the event', async () => {
  const response = await send(captured);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ credited: true });
  expect(credit).toHaveBeenCalledWith('order_1', 'pay_1');
});

test('a retried webhook is answered OK without a second credit', async () => {
  credit.mockResolvedValue({ customerId: 'cust-1', creditedPaise: 50_000, duplicate: true });
  expect(await (await send(captured)).json()).toEqual({ credited: false });
});

test('a bad signature is refused and nothing is credited', async () => {
  expect((await send(captured, 'forged')).status).toBe(400);
  expect((await send(captured.replace('pay_1', 'pay_2'), createHmac('sha256', 'hook-secret').update(captured).digest('hex'))).status).toBe(400);
  expect(credit).not.toHaveBeenCalled();
});

test('other events, and orders that are not wallet recharges, are ignored', async () => {
  expect(await (await send(JSON.stringify({ event: 'refund.created', payload: {} }))).json()).toEqual({ ignored: true });
  credit.mockRejectedValue(new HttpError(404, 'not ours'));
  expect(await (await send(captured)).json()).toEqual({ ignored: true });
});
