import { beforeEach, describe, expect, test, vi } from 'vitest';
import { applyRiderAction, type RiderActionInput } from '../src/delivery/engine.js';

// A small in-memory stand-in for the database. Unique keys fail like Postgres (code P2002).
const { fake, state } = vi.hoisted(() => {
  const state = {
    deliveries: new Map<string, any>(),
    balance: 0,
    txns: [] as any[],
    actions: new Map<string, any>(),
    redemptionDiscount: 0,
  };
  const duplicate = () => Object.assign(new Error('duplicate key'), { code: 'P2002' });
  const fake: any = {
    settings: { upsert: async () => ({ cutoffTime: '20:00', lockoutTime: '07:00' }) },
    riderAction: {
      findUnique: async ({ where }: any) => state.actions.get(where.clientActionId) ?? null,
      create: async ({ data }: any) => {
        if (state.actions.has(data.clientActionId)) throw duplicate();
        state.actions.set(data.clientActionId, data);
        return data;
      },
    },
    delivery: {
      findUnique: async ({ where }: any) => {
        const d = state.deliveries.get(where.id);
        return d ? structuredClone(d) : null;
      },
      updateMany: async ({ where, data }: any) => {
        const d = state.deliveries.get(where.id);
        if (!d || d.status !== where.status || d.reason !== where.reason) return { count: 0 };
        Object.assign(d, data);
        return { count: 1 };
      },
    },
    offerRedemption: {
      update: async ({ data }: any) => {
        state.redemptionDiscount += data.discountPaise.increment;
        return {};
      },
    },
    customer: {
      update: async ({ data }: any) => {
        state.balance -= data.walletBalancePaise.decrement;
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

const at = (ist: string) => new Date(`${ist}+05:30`);
const MIN = 60_000;

beforeEach(() => {
  state.deliveries.clear();
  state.actions.clear();
  state.txns.length = 0;
  state.balance = 50_000;
  state.redemptionDiscount = 0;
  state.deliveries.set('stop-1', {
    id: 'stop-1',
    customerId: 'cust-1',
    riderId: 'rider-1',
    date: new Date('2026-12-09'),
    status: 'PENDING',
    reason: null,
    items: [{ productId: 'milk', quantity: 2, unitPricePaise: 6000 }],
  });
});

let n = 0;
const action = (over: Partial<RiderActionInput> = {}): RiderActionInput => ({
  clientActionId: `action-${++n}`,
  deliveryId: 'stop-1',
  type: 'DELIVERED',
  takenAt: '2026-12-09T01:00:00Z',
  ageMs: 0,
  latitude: 19.01,
  longitude: 72.81,
  ...over,
});

describe('wallet deduction', () => {
  test('Delivered charges the order once, with a wallet line', async () => {
    const result = await applyRiderAction('rider-1', action(), at('2026-12-09T06:30:00'));
    expect(result).toMatchObject({ accepted: true });
    expect(state.balance).toBe(50_000 - 12_000);
    expect(state.txns).toEqual([expect.objectContaining({ amountPaise: -12_000, balanceAfterPaise: 38_000, idempotencyKey: 'delivery:stop-1' })]);
    expect(state.deliveries.get('stop-1')).toMatchObject({ status: 'DELIVERED', proofLatitude: 19.01, markedAt: at('2026-12-09T06:30:00') });
  });

  test('marking the same stop Delivered twice charges once', async () => {
    await applyRiderAction('rider-1', action(), at('2026-12-09T06:30:00'));
    const again = await applyRiderAction('rider-1', action(), at('2026-12-09T06:31:00'));
    expect(again).toMatchObject({ accepted: true, message: 'Already delivered.' });
    expect(state.txns).toHaveLength(1);
    expect(state.balance).toBe(38_000);
  });

  test('Not delivered never charges and keeps the reason', async () => {
    await applyRiderAction('rider-1', action({ type: 'NOT_DELIVERED', reason: 'GATE_LOCKED' }), at('2026-12-09T06:30:00'));
    expect(state.txns).toHaveLength(0);
    expect(state.deliveries.get('stop-1')).toMatchObject({ status: 'NOT_DELIVERED', reason: 'GATE_LOCKED' });
  });

  test('a stop at an intro price charges the price after the offer and shows the saving', async () => {
    Object.assign(state.deliveries.get('stop-1'), {
      discountPaise: 5900,
      redemptionId: 'use-1',
      redemption: { offer: { name: 'Welcome week' } },
    });
    await applyRiderAction('rider-1', action(), at('2026-12-09T06:30:00'));
    expect(state.txns).toEqual([
      expect.objectContaining({ amountPaise: -(12_000 - 5900), savingPaise: 5900, note: 'Delivery on 2026-12-09 · Welcome week' }),
    ]);
    expect(state.redemptionDiscount).toBe(5900);
  });

  test("another rider's stop is refused", async () => {
    const result = await applyRiderAction('rider-2', action(), at('2026-12-09T06:30:00'));
    expect(result.accepted).toBe(false);
    expect(state.txns).toHaveLength(0);
  });
});

describe('offline sync without duplicates', () => {
  test('the same action synced twice is applied once and answered the same way', async () => {
    const queued = action();
    const first = await applyRiderAction('rider-1', queued, at('2026-12-09T06:30:00'));
    const second = await applyRiderAction('rider-1', queued, at('2026-12-09T06:45:00'));
    expect(second).toEqual({ ...first, duplicate: true });
    expect(state.txns).toHaveLength(1);
    expect(state.actions.size).toBe(1);
  });

  test('the same action sent twice at the same moment never charges twice', async () => {
    const queued = action();
    await Promise.allSettled([
      applyRiderAction('rider-1', queued, at('2026-12-09T06:30:00')),
      applyRiderAction('rider-1', queued, at('2026-12-09T06:30:00')),
    ]);
    expect(state.txns).toHaveLength(1);
    expect(state.balance).toBe(38_000);
  });
});

describe('7 AM lockout', () => {
  test('marked offline at 6:55 and synced at 7:20 is accepted and charged, though the sweep had closed the stop', async () => {
    Object.assign(state.deliveries.get('stop-1'), { status: 'NOT_DELIVERED', reason: 'MISSED_WINDOW' });
    const result = await applyRiderAction('rider-1', action({ ageMs: 25 * MIN }), at('2026-12-09T07:20:00'));
    expect(result.accepted).toBe(true);
    expect(state.deliveries.get('stop-1')).toMatchObject({ status: 'DELIVERED', reason: null, markedAt: at('2026-12-09T06:55:00') });
    expect(state.txns).toHaveLength(1);
  });

  test('marked at 7:05 is refused and not charged, and re-syncing it gives the same refusal', async () => {
    const late = action({ ageMs: 15 * MIN });
    const result = await applyRiderAction('rider-1', late, at('2026-12-09T07:20:00'));
    expect(result).toMatchObject({ accepted: false });
    expect(state.txns).toHaveLength(0);
    expect(await applyRiderAction('rider-1', late, at('2026-12-09T08:00:00'))).toMatchObject({ accepted: false, duplicate: true });
  });
});
