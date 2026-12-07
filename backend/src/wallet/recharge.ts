import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { isDuplicateKey, LONG_TRANSACTION } from '../transactions.js';

export interface RechargeResult {
  customerId: string;
  creditedPaise: number;
  /** True when this payment was credited before: nothing was added again. */
  duplicate: boolean;
}

/**
 * Credits a paid Razorpay order to the customer's wallet, exactly once.
 * Call only after the payment is proven genuine (checkout signature or webhook signature).
 * The amount comes from the order stored when it was created, never from the caller.
 * The checkout callback and the webhook may both arrive, in any order and more than once:
 * the order is claimed with a conditional update, and the wallet line has the unique key "razorpay:<payment id>".
 */
export async function creditRecharge(razorpayOrderId: string, razorpayPaymentId: string, now = new Date()): Promise<RechargeResult> {
  const already = async () => {
    const order = await db.paymentOrder.findUnique({ where: { razorpayOrderId } });
    if (!order?.razorpayPaymentId) return null;
    return { customerId: order.customerId, creditedPaise: order.amountPaise, duplicate: true };
  };

  try {
    return await db.$transaction(async (tx) => {
      const order = await tx.paymentOrder.findUnique({ where: { razorpayOrderId } });
      if (!order) throw new HttpError(404, 'This payment was not started here.');
      // Razorpay lets an order be paid only once, so a paid order needs nothing more.
      if (order.razorpayPaymentId) return { customerId: order.customerId, creditedPaise: order.amountPaise, duplicate: true };

      const { count } = await tx.paymentOrder.updateMany({
        where: { id: order.id, razorpayPaymentId: null },
        data: { razorpayPaymentId, paidAt: now },
      });
      if (count === 0) throw new HttpError(409, 'This payment is being recorded. Please refresh.');

      const customer = await tx.customer.update({
        where: { userId: order.customerId },
        data: { walletBalancePaise: { increment: order.amountPaise } },
      });
      await tx.walletTransaction.create({
        data: {
          customerId: order.customerId,
          type: 'RECHARGE',
          amountPaise: order.amountPaise,
          balanceAfterPaise: customer.walletBalancePaise,
          note: 'Wallet recharge',
          idempotencyKey: `razorpay:${razorpayPaymentId}`,
        },
      });
      return { customerId: order.customerId, creditedPaise: order.amountPaise, duplicate: false };
    }, LONG_TRANSACTION);
  } catch (e) {
    // Another copy of the same callback won the race: answer as it did.
    if (isDuplicateKey(e) || (e instanceof HttpError && e.status === 409)) {
      const first = await already();
      if (first) return first;
    }
    throw e;
  }
}
