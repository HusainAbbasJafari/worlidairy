import { beforeEach, expect, test, vi } from 'vitest';
import { creditRecharge } from '../src/wallet/recharge.js';

// A small in-memory stand-in for the database. Unique keys fail like Postgres (code P2002).
const { fake, state } = vi.hoisted(() => {
  const state = { orders: [] as any[], balance: 0, txns: [] as any[] };
  const duplicate = () => Object.assign(new Error('duplicate key'), { code: 'P2002' });
  // Lets two transactions interleave, as they would on a real database.
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const fake: any = {
    paymentOrder: {
      findUnique: async ({ where }: any) => {
        await tick();
        const order = state.orders.find((o) => o.razorpayOrderId === where.razorpayOrderId);
        return order ? { ...order } : null;
      },
      updateMany: async ({ where, data }: any) => {
        await tick();
        const order = state.orders.find((o) => o.id === where.id && o.razorpayPaymentId === where.razorpayPaymentId);
        if (!order) return { count: 0 };
        Object.assign(order, data);
        return { count: 1 };
      },
    },
    customer: {
      update: async ({ data }: any) => {
        state.balance += data.walletBalancePaise.increment;
        return { walletBalancePaise: state.balance };
      },
    },
    walletTransaction: {
      create: async ({ data }: any) => {
        if (state.txns.some((t) => t.idempotencyKey === data.idempotencyKey)) throw duplicate();
        state.txns.push(data);
        return data;
      },
    },
    $transaction: async (fn: (tx: unknown) => unknown) => fn(fake),
  };
  return { fake, state };
});
vi.mock('../src/db.js', () => ({ db: fake }));

beforeEach(() => {
  state.balance = 5000;
  state.txns.length = 0;
  state.orders = [{ id: 'po-1', razorpayOrderId: 'order_1', razorpayPaymentId: null, customerId: 'cust-1', amountPaise: 50_000 }];
});

test('a paid order credits the stored amount, with a wallet line', async () => {
  const result = await creditRecharge('order_1', 'pay_1');
  expect(result).toEqual({ customerId: 'cust-1', creditedPaise: 50_000, duplicate: false });
  expect(state.balance).toBe(55_000);
  expect(state.txns).toEqual([
    expect.objectContaining({ type: 'RECHARGE', amountPaise: 50_000, balanceAfterPaise: 55_000, idempotencyKey: 'razorpay:pay_1' }),
  ]);
  expect(state.orders[0]).toMatchObject({ razorpayPaymentId: 'pay_1' });
});

test('the same callback twice credits once', async () => {
  await creditRecharge('order_1', 'pay_1');
  const again = await creditRecharge('order_1', 'pay_1');
  expect(again).toMatchObject({ duplicate: true, creditedPaise: 50_000 });
  expect(state.txns).toHaveLength(1);
  expect(state.balance).toBe(55_000);
});

test('the checkout callback and the webhook arriving at the same moment credit once', async () => {
  const results = await Promise.all([creditRecharge('order_1', 'pay_1'), creditRecharge('order_1', 'pay_1')]);
  expect(results.map((r) => r.duplicate).sort()).toEqual([false, true]);
  expect(state.txns).toHaveLength(1);
  expect(state.balance).toBe(55_000);
});

test('an order that was not created here is refused', async () => {
  await expect(creditRecharge('order_x', 'pay_1')).rejects.toMatchObject({ status: 404 });
  expect(state.txns).toHaveLength(0);
});
