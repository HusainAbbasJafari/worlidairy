import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createToken } from '../src/auth/token.js';

const { createOrder, saveOrder, credit } = vi.hoisted(() => ({
  createOrder: vi.fn(async () => ({ id: 'order_new' })),
  saveOrder: vi.fn(async () => ({})),
  credit: vi.fn(async () => ({ customerId: 'cust-1', creditedPaise: 50_000, bonusPaise: 0, duplicate: false })),
}));
vi.mock('../src/db.js', () => ({
  db: {
    user: { findUnique: async () => ({ id: 'cust-1', role: 'CUSTOMER', name: 'Asha', phone: '9000000101' }) },
    paymentOrder: { create: saveOrder },
    customer: { findUniqueOrThrow: async () => ({ walletBalancePaise: 55_000 }) },
  },
}));
vi.mock('../src/payments/razorpay.js', async (original) => ({
  ...(await original<typeof import('../src/payments/razorpay.js')>()),
  createRazorpayOrder: createOrder,
}));
vi.mock('../src/wallet/recharge.js', () => ({ creditRecharge: credit }));
// One recharge offer, open to everyone, all the time.
vi.mock('../src/offers/store.js', () => ({
  loadOffers: async () => [
    {
      id: 'bonus',
      name: '₹100 bonus on ₹2,000',
      type: 'RECHARGE_BONUS',
      valuePaise: 100_00,
      minRechargePaise: 2000_00,
      productId: null,
      days: null,
      newCustomersOnly: false,
      startDate: '2000-01-01',
      endDate: '2999-12-31',
      usageLimit: 1,
      active: true,
    },
  ],
  eligibilityOf: async () => () => ({ uses: 0, hasDelivered: true }),
}));

let server: Server;
let url: string;

beforeAll(async () => {
  process.env.JWT_SECRET = 'test-secret';
  process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
  process.env.RAZORPAY_KEY_SECRET = 'rzp-secret';
  server = createApp().listen(0);
  await once(server, 'listening');
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => vi.clearAllMocks());

const post = (path: string, body: object, auth = true) =>
  fetch(url + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: `Bearer ${createToken('cust-1')}` }) },
    body: JSON.stringify(body),
  });

test('a recharge order is made on the server for the amount asked, and only the key id goes back', async () => {
  const response = await post('/customer/wallet/recharges', { amountPaise: 50_000 });
  expect(response.status).toBe(201);
  const body = await response.json();
  expect(body).toMatchObject({ keyId: 'rzp_test_key', razorpayOrderId: 'order_new', amountPaise: 50_000 });
  expect(JSON.stringify(body)).not.toContain('rzp-secret');
  expect(createOrder).toHaveBeenCalledWith(50_000, { customerId: 'cust-1' });
  expect(saveOrder).toHaveBeenCalledWith({
    data: { razorpayOrderId: 'order_new', customerId: 'cust-1', amountPaise: 50_000, offerId: undefined, bonusPaise: 0 },
  });
  expect(body.bonus).toBeNull();
});

test('a recharge that qualifies for an offer is told its bonus before paying, and the bonus is kept on the order', async () => {
  const body = await (await post('/customer/wallet/recharges', { amountPaise: 2000_00 })).json();
  expect(body.bonus).toEqual({ offerName: '₹100 bonus on ₹2,000', bonusPaise: 100_00 });
  expect(saveOrder).toHaveBeenCalledWith({ data: expect.objectContaining({ offerId: 'bonus', bonusPaise: 100_00 }) });
});

test('recharge amounts are limited to whole rupees from ₹100 to ₹20,000', async () => {
  for (const amountPaise of [99_00, 20_000_01, 500_50, -100_00]) {
    expect((await post('/customer/wallet/recharges', { amountPaise })).status).toBe(400);
  }
  expect(createOrder).not.toHaveBeenCalled();
});

const signed = (orderId: string, paymentId: string) => ({
  razorpay_order_id: orderId,
  razorpay_payment_id: paymentId,
  razorpay_signature: createHmac('sha256', 'rzp-secret').update(`${orderId}|${paymentId}`).digest('hex'),
});

test('a payment with a valid signature is credited', async () => {
  const response = await post('/payments/razorpay/verify', signed('order_1', 'pay_1'), false);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ creditedPaise: 50_000, bonusPaise: 0, duplicate: false, balancePaise: 55_000 });
  expect(credit).toHaveBeenCalledWith('order_1', 'pay_1');
});

test('a forged or mismatched signature is never credited', async () => {
  const forged = { ...signed('order_1', 'pay_1'), razorpay_payment_id: 'pay_other' };
  expect((await post('/payments/razorpay/verify', forged, false)).status).toBe(400);
  expect((await post('/payments/razorpay/verify', { ...forged, razorpay_signature: 'nope' }, false)).status).toBe(400);
  expect(credit).not.toHaveBeenCalled();
});
