import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { isDuplicateKey, LONG_TRANSACTION } from '../transactions.js';

export interface RechargeResult {
  customerId: string;
  creditedPaise: number;
  /** The offer bonus credited with it; 0 when there was none or the usage limit was already reached. */
  bonusPaise: number;
  /** True when this payment was credited before: nothing was added again. */
  duplicate: boolean;
}

/**
 * Credits a paid Razorpay order to the customer's wallet, exactly once.
 * Call only after the payment is proven genuine (checkout signature or webhook signature).
 * The amount comes from the order stored when it was created, never from the caller.
 * The checkout callback and the webhook may both arrive, in any order and more than once:
 * the order is claimed with a conditional update, and the wallet line has the unique key "razorpay:<payment id>".
 * A bonus shown when the order was made is credited with it, as its own wallet line, if the customer
 * is still within the offer's usage limit. The bonus is honoured even if the offer ended since: they paid expecting it.
 */
/** The answer for a payment that was credited before, with the bonus it got then. */
async function paidBefore(order: { customerId: string; amountPaise: number; razorpayPaymentId: string | null }): Promise<RechargeResult> {
  const bonus = await db.offerRedemption.findUnique({ where: { idempotencyKey: `razorpay:${order.razorpayPaymentId}` } });
  return { customerId: order.customerId, creditedPaise: order.amountPaise, bonusPaise: bonus?.discountPaise ?? 0, duplicate: true };
}

export async function creditRecharge(razorpayOrderId: string, razorpayPaymentId: string, now = new Date()): Promise<RechargeResult> {
  const already = async () => {
    const order = await db.paymentOrder.findUnique({ where: { razorpayOrderId } });
    if (!order?.razorpayPaymentId) return null;
    return paidBefore(order);
  };

  try {
    return await db.$transaction(async (tx) => {
      const order = await tx.paymentOrder.findUnique({ where: { razorpayOrderId } });
      if (!order) throw new HttpError(404, 'This payment was not started here.');
      // Razorpay lets an order be paid only once, so a paid order needs nothing more.
      if (order.razorpayPaymentId) return paidBefore(order);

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

      let bonusPaise = 0;
      const offer = order.offerId && order.bonusPaise > 0 ? await tx.offer.findUnique({ where: { id: order.offerId } }) : null;
      if (offer) {
        // The customer row is locked by the update above, so two payments by one customer count uses one after the other.
        // The unique (offer, customer, use number) is the last guard: the limit can never be passed.
        const uses = await tx.offerRedemption.count({ where: { offerId: offer.id, customerId: order.customerId } });
        if (uses < offer.usageLimit) {
          bonusPaise = order.bonusPaise;
          await tx.offerRedemption.create({
            data: {
              offerId: offer.id,
              customerId: order.customerId,
              useNumber: uses + 1,
              discountPaise: bonusPaise,
              idempotencyKey: `razorpay:${razorpayPaymentId}`,
            },
          });
          const after = await tx.customer.update({
            where: { userId: order.customerId },
            data: { walletBalancePaise: { increment: bonusPaise } },
          });
          await tx.walletTransaction.create({
            data: {
              customerId: order.customerId,
              type: 'OFFER_BONUS',
              amountPaise: bonusPaise,
              balanceAfterPaise: after.walletBalancePaise,
              note: `Offer: ${offer.name}`,
              idempotencyKey: `offer:razorpay:${razorpayPaymentId}`,
            },
          });
        }
      }
      return { customerId: order.customerId, creditedPaise: order.amountPaise, bonusPaise, duplicate: false };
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
