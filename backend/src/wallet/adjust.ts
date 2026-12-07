import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { isDuplicateKey, LONG_TRANSACTION } from '../transactions.js';

export interface Adjustment {
  customerId: string;
  /** Positive credits the wallet, negative debits it. */
  amountPaise: number;
  reason: string;
  /** Made by the admin's screen once per form, so a double tap or a retry is applied once. */
  requestId: string;
  adminName: string;
}

/**
 * A manual credit or debit by the admin, with a reason the customer sees on their statement.
 * A debit can never take the balance below zero.
 */
export async function adjustWallet(a: Adjustment) {
  const idempotencyKey = `admin:${a.requestId}`;
  const replay = async () => {
    const first = await db.walletTransaction.findUnique({ where: { idempotencyKey } });
    return first && { balancePaise: first.balanceAfterPaise, duplicate: true };
  };
  const seen = await replay();
  if (seen) return seen;

  try {
    return await db.$transaction(async (tx) => {
      // Debits only go through if the balance covers them, checked in the same statement that changes it.
      const { count } = await tx.customer.updateMany({
        where: { userId: a.customerId, ...(a.amountPaise < 0 && { walletBalancePaise: { gte: -a.amountPaise } }) },
        data: { walletBalancePaise: { increment: a.amountPaise } },
      });
      if (count === 0) {
        const exists = await tx.customer.findUnique({ where: { userId: a.customerId } });
        throw exists
          ? new HttpError(409, 'The balance is lower than this debit. A wallet cannot go below zero.')
          : new HttpError(404, 'Customer not found.');
      }
      const customer = await tx.customer.findUniqueOrThrow({ where: { userId: a.customerId } });
      await tx.walletTransaction.create({
        data: {
          customerId: a.customerId,
          type: 'ADMIN_ADJUSTMENT',
          amountPaise: a.amountPaise,
          balanceAfterPaise: customer.walletBalancePaise,
          note: `${a.reason} (by ${a.adminName})`,
          idempotencyKey,
        },
      });
      return { balancePaise: customer.walletBalancePaise, duplicate: false };
    }, LONG_TRANSACTION);
  } catch (e) {
    if (isDuplicateKey(e)) {
      const first = await replay();
      if (first) return first;
    }
    throw e;
  }
}
