import { beforeEach, expect, test, vi } from 'vitest';
import { awardMilestones } from '../src/streak/rewards.js';

// A small in-memory stand-in for the database. Unique keys fail like Postgres (code P2002).
const { fake, state } = vi.hoisted(() => {
  const state = { stops: [] as any[], rewards: [] as any[], txns: [] as any[], balance: 0 };
  const duplicate = () => Object.assign(new Error('duplicate key'), { code: 'P2002' });
  // Lets two requests interleave, as they would on a real database.
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const fake: any = {
    delivery: { findMany: async () => state.stops },
    milestoneReward: {
      findMany: async () => {
        await tick();
        return state.rewards.map((r) => ({ days: r.days }));
      },
      create: async ({ data }: any) => {
        await tick();
        if (state.rewards.some((r) => r.customerId === data.customerId && r.days === data.days)) throw duplicate();
        state.rewards.push(data);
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
    // The reward row is written first, so a duplicate fails before the balance changes.
    $transaction: async (fn: (tx: unknown) => unknown) => fn(fake),
  };
  return { fake, state };
});
vi.mock('../src/db.js', () => ({ db: fake }));

const deliveredDays = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2026, 10, 1 + i)), status: 'DELIVERED', reason: null }));

beforeEach(() => {
  state.rewards.length = 0;
  state.txns.length = 0;
  state.balance = 0;
});

test('reaching 7 days pays the 7-day reward into the wallet, with a reward line', async () => {
  state.stops = deliveredDays(7);
  const streak = await awardMilestones('cust-1');
  expect(streak.days).toBe(7);
  expect(state.balance).toBe(20_00);
  expect(state.txns).toEqual([expect.objectContaining({ type: 'REWARD', amountPaise: 20_00, idempotencyKey: 'milestone:cust-1:7' })]);
});

test('checking again pays nothing more', async () => {
  state.stops = deliveredDays(8);
  await awardMilestones('cust-1');
  await awardMilestones('cust-1');
  expect(state.txns).toHaveLength(1);
  expect(state.balance).toBe(20_00);
});

test('two requests at the same moment pay the reward once', async () => {
  state.stops = deliveredDays(7);
  await Promise.all([awardMilestones('cust-1'), awardMilestones('cust-1')]);
  expect(state.txns).toHaveLength(1);
  expect(state.balance).toBe(20_00);
});

test('a new streak reaching 7 days again earns nothing: each milestone is paid once, ever', async () => {
  state.rewards.push({ customerId: 'cust-1', days: 7 });
  state.stops = deliveredDays(7);
  await awardMilestones('cust-1');
  expect(state.txns).toHaveLength(0);
});

test('a streak below the first milestone earns nothing', async () => {
  state.stops = deliveredDays(6);
  await awardMilestones('cust-1');
  expect(state.txns).toHaveLength(0);
});
