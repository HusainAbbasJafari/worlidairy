import { beforeEach, expect, test, vi } from 'vitest';
import { adjustWallet } from '../src/wallet/adjust.js';

// In-memory database. The transaction is all-or-nothing, like Postgres: a failed one leaves no trace.
const { fake, state } = vi.hoisted(() => {
  const state = { balance: 0, txns: [] as any[] };
  const duplicate = () => Object.assign(new Error('duplicate key'), { code: 'P2002' });
  const fake: any = {
    customer: {
      updateMany: async ({ where, data }: any) => {
        if (where.userId !== 'cust-1') return { count: 0 };
        if (where.walletBalancePaise && state.balance < where.walletBalancePaise.gte) return { count: 0 };
        state.balance += data.walletBalancePaise.increment;
        return { count: 1 };
      },
      findUnique: async ({ where }: any) => (where.userId === 'cust-1' ? { walletBalancePaise: state.balance } : null),
      findUniqueOrThrow: async () => ({ walletBalancePaise: state.balance }),
    },
    walletTransaction: {
      findUnique: async ({ where }: any) => state.txns.find((t) => t.idempotencyKey === where.idempotencyKey) ?? null,
      create: async ({ data }: any) => {
        if (state.txns.some((t) => t.idempotencyKey === data.idempotencyKey)) throw duplicate();
        state.txns.push(data);
        return data;
      },
    },
    $transaction: async (fn: (tx: unknown) => unknown) => {
      const saved = { balance: state.balance, txns: [...state.txns] };
      try {
        return await fn(fake);
      } catch (e) {
        Object.assign(state, saved);
        throw e;
      }
    },
  };
  return { fake, state };
});
vi.mock('../src/db.js', () => ({ db: fake }));

beforeEach(() => {
  state.balance = 10_000;
  state.txns = [];
});

const adjust = (amountPaise: number, requestId = `req-${amountPaise}`) =>
  adjustWallet({ customerId: 'cust-1', amountPaise, reason: 'Milk was spoilt', requestId, adminName: 'Dairy Admin' });

test('a credit adds to the balance with the reason on the statement', async () => {
  expect(await adjust(6000)).toEqual({ balancePaise: 16_000, duplicate: false });
  expect(state.txns).toEqual([
    expect.objectContaining({ type: 'ADMIN_ADJUSTMENT', amountPaise: 6000, balanceAfterPaise: 16_000, note: 'Milk was spoilt (by Dairy Admin)' }),
  ]);
});

test('a debit takes money off', async () => {
  expect(await adjust(-4000)).toEqual({ balancePaise: 6000, duplicate: false });
});

test('a debit larger than the balance is refused and changes nothing', async () => {
  await expect(adjust(-10_001)).rejects.toMatchObject({ status: 409 });
  expect(state.balance).toBe(10_000);
  expect(state.txns).toHaveLength(0);
});

test('the same request twice (a double tap) is applied once', async () => {
  await adjust(5000, 'req-same');
  expect(await adjust(5000, 'req-same')).toEqual({ balancePaise: 15_000, duplicate: true });
  expect(state.balance).toBe(15_000);
  expect(state.txns).toHaveLength(1);
});

test('an unknown customer is refused', async () => {
  await expect(adjustWallet({ customerId: 'nobody', amountPaise: 100, reason: 'x', requestId: 'r', adminName: 'A' })).rejects.toMatchObject({ status: 404 });
});
