import { beforeEach, describe, expect, test, vi } from 'vitest';
import { creditRecharge } from '../src/wallet/recharge.js';

// A small in-memory stand-in for the database. Unique keys fail like Postgres (code P2002).
const { fake, state } = vi.hoisted(() => {
  const state = { orders: [] as any[], balance: 0, txns: [] as any[], offers: [] as any[], redemptions: [] as any[] };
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
    offer: {
      findUnique: async ({ where }: any) => state.offers.find((o) => o.id === where.id) ?? null,
    },
    offerRedemption: {
      count: async ({ where }: any) => state.redemptions.filter((r) => r.offerId === where.offerId && r.customerId === where.customerId).length,
      findUnique: async ({ where }: any) => state.redemptions.find((r) => r.idempotencyKey === where.idempotencyKey) ?? null,
      create: async ({ data }: any) => {
        const taken = (r: any) =>
          r.idempotencyKey === data.idempotencyKey || (r.offerId === data.offerId && r.customerId === data.customerId && r.useNumber === data.useNumber);
        if (state.redemptions.some(taken)) throw duplicate();
        state.redemptions.push(data);
        return data;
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
  state.redemptions.length = 0;
  state.offers = [{ id: 'bonus', name: '₹100 bonus on ₹2,000', usageLimit: 1 }];
  state.orders = [{ id: 'po-1', razorpayOrderId: 'order_1', razorpayPaymentId: null, customerId: 'cust-1', amountPaise: 50_000 }];
});

test('a paid order credits the stored amount, with a wallet line', async () => {
  const result = await creditRecharge('order_1', 'pay_1');
  expect(result).toEqual({ customerId: 'cust-1', creditedPaise: 50_000, bonusPaise: 0, duplicate: false });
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

describe('offer bonus', () => {
  const withBonus = (id: string, razorpayOrderId: string) => ({
    id,
    razorpayOrderId,
    razorpayPaymentId: null,
    customerId: 'cust-1',
    amountPaise: 2000_00,
    offerId: 'bonus',
    bonusPaise: 100_00,
  });
  beforeEach(() => {
    state.orders = [withBonus('po-1', 'order_1'), withBonus('po-2', 'order_2')];
  });

  test('is credited with the payment, as its own offer line after the recharge line', async () => {
    const result = await creditRecharge('order_1', 'pay_1');
    expect(result).toMatchObject({ creditedPaise: 2000_00, bonusPaise: 100_00 });
    expect(state.balance).toBe(5000 + 2100_00);
    expect(state.txns.map((t) => [t.type, t.amountPaise])).toEqual([
      ['RECHARGE', 2000_00],
      ['OFFER_BONUS', 100_00],
    ]);
    expect(state.redemptions).toEqual([expect.objectContaining({ offerId: 'bonus', useNumber: 1, discountPaise: 100_00 })]);
  });

  test('a repeated callback never pays the bonus twice, and reports the bonus it got', async () => {
    await creditRecharge('order_1', 'pay_1');
    const again = await creditRecharge('order_1', 'pay_1');
    expect(again).toMatchObject({ duplicate: true, bonusPaise: 100_00 });
    expect(state.txns).toHaveLength(2);
    expect(state.redemptions).toHaveLength(1);
  });

  test('a second payment past the usage limit is credited without the bonus', async () => {
    await creditRecharge('order_1', 'pay_1');
    const second = await creditRecharge('order_2', 'pay_2');
    expect(second).toMatchObject({ creditedPaise: 2000_00, bonusPaise: 0, duplicate: false });
    expect(state.balance).toBe(5000 + 2100_00 + 2000_00);
    expect(state.txns.filter((t) => t.type === 'OFFER_BONUS')).toHaveLength(1);
  });
});
