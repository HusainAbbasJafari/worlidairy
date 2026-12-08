import { fromDb } from '../dates.js';
import { db } from '../db.js';
import { currentStreak, MILESTONES, milestonesDue, nextMilestone } from '../domain/streak.js';
import { isDuplicateKey, LONG_TRANSACTION } from '../transactions.js';

/** The customer's streak, worked out from their stops on the server. */
async function streakOf(customerId: string) {
  const stops = await db.delivery.findMany({ where: { customerId }, select: { date: true, status: true, reason: true } });
  return currentStreak(stops.map((s) => ({ ...s, date: fromDb(s.date) })));
}

/**
 * Credits every milestone the current streak has reached and the customer has not been rewarded for.
 * Safe to call any number of times, at once too: each milestone is a unique (customer, days) row
 * and its wallet line has the unique key "milestone:<customer>:<days>", so it is paid once, ever.
 */
export async function awardMilestones(customerId: string) {
  return (await award(customerId)).streak;
}

/** awardMilestones, also returning the rewards already earned before it ran and how many it paid now. */
async function award(customerId: string) {
  const [streak, earned] = await Promise.all([streakOf(customerId), db.milestoneReward.findMany({ where: { customerId } })]);
  const due = milestonesDue(streak.days, earned.map((e) => e.days));

  for (const milestone of due) {
    try {
      await db.$transaction(async (tx) => {
        await tx.milestoneReward.create({ data: { customerId, days: milestone.days } });
        const customer = await tx.customer.update({
          where: { userId: customerId },
          data: { walletBalancePaise: { increment: milestone.rewardPaise } },
        });
        await tx.walletTransaction.create({
          data: {
            customerId,
            type: 'REWARD',
            amountPaise: milestone.rewardPaise,
            balanceAfterPaise: customer.walletBalancePaise,
            note: `Streak reward: ${milestone.badge} (${milestone.days} days)`,
            idempotencyKey: `milestone:${customerId}:${milestone.days}`,
          },
        });
      }, LONG_TRANSACTION);
    } catch (e) {
      // Another request paid this milestone a moment ago.
      if (!isDuplicateKey(e)) throw e;
    }
  }
  return { streak, earned, paidNow: due.length };
}

/** What the home screen shows: the streak, the next milestone, and every badge with when it was earned. */
export async function streakSummary(customerId: string) {
  const { streak, earned: before, paidNow } = await award(customerId);
  // Read again only if a reward was just paid, to show when it was earned.
  const earned = paidNow > 0 ? await db.milestoneReward.findMany({ where: { customerId } }) : before;
  return {
    days: streak.days,
    since: streak.since,
    next: nextMilestone(streak.days),
    badges: MILESTONES.map((m) => ({ ...m, earnedAt: earned.find((e) => e.days === m.days)?.createdAt ?? null })),
  };
}
