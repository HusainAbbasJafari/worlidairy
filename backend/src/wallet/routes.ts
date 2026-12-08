import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { db } from '../db.js';
import { ensureDeliveryDays } from '../delivery/engine.js';
import { rechargeBonus } from '../domain/offers.js';
import { istDate } from '../domain/time.js';
import { isLowBalance, walletCoverage } from '../domain/wallet.js';
import { HttpError } from '../errors.js';
import { eligibilityOf, loadOffers, offersFor } from '../offers/store.js';
import { createRazorpayOrder, isValidPaymentSignature, razorpayKeyId } from '../payments/razorpay.js';
import { comingDayCosts } from './coverage.js';
import { creditRecharge } from './recharge.js';

export const MIN_RECHARGE_PAISE = 100_00;
export const MAX_RECHARGE_PAISE = 20_000_00;

export const walletRoutes = Router();
const customerOnly = requireUser('CUSTOMER');

// Balance, how long it lasts, and a line for every credit and deduction, newest first.
walletRoutes.get('/customer/wallet', customerOnly, async (_req, res) => {
  const customerId = res.locals.user.id;
  await ensureDeliveryDays();
  const [customer, transactions, offers, dayCosts] = await Promise.all([
    db.customer.findUniqueOrThrow({ where: { userId: customerId } }),
    db.walletTransaction.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    offersFor(customerId, istDate(new Date())),
    comingDayCosts(customerId),
  ]);
  const coverage = walletCoverage(customer.walletBalancePaise, dayCosts);

  res.json({
    balancePaise: customer.walletBalancePaise,
    coverage: { ...coverage, low: isLowBalance(coverage) },
    minRechargePaise: MIN_RECHARGE_PAISE,
    maxRechargePaise: MAX_RECHARGE_PAISE,
    // Recharge bonuses this customer can still get, so the app can show the bonus before paying.
    rechargeOffers: offers.filter((o) => o.type === 'RECHARGE_BONUS'),
    transactions: transactions.map((t) => ({
      id: t.id,
      type: t.type,
      amountPaise: t.amountPaise,
      balanceAfterPaise: t.balanceAfterPaise,
      note: t.note,
      savingPaise: t.savingPaise,
      createdAt: t.createdAt,
    })),
  });
});

// Step 1 of a recharge: the order, and its amount, are made here. The app then opens Razorpay's checkout for it.
// The server picks the offer bonus and stores it on the order, so what the customer is shown is what they get.
walletRoutes.post('/customer/wallet/recharges', customerOnly, async (req, res) => {
  const { amountPaise } = z
    .object({
      amountPaise: z
        .number()
        .int()
        .min(MIN_RECHARGE_PAISE, `Recharge at least ₹${MIN_RECHARGE_PAISE / 100}.`)
        .max(MAX_RECHARGE_PAISE, `Recharge at most ₹${(MAX_RECHARGE_PAISE / 100).toLocaleString('en-IN')} at a time.`)
        .refine((v) => v % 100 === 0, 'Enter a whole number of rupees.'),
    })
    .parse(req.body);
  const user = res.locals.user;

  const [offers, who] = await Promise.all([loadOffers('RECHARGE_BONUS'), eligibilityOf(user.id)]);
  const bonus = rechargeBonus(offers, amountPaise, istDate(new Date()), who);

  const order = await createRazorpayOrder(amountPaise, { customerId: user.id });
  await db.paymentOrder.create({
    data: { razorpayOrderId: order.id, customerId: user.id, amountPaise, offerId: bonus?.offer.id, bonusPaise: bonus?.bonusPaise ?? 0 },
  });

  res.status(201).json({
    keyId: razorpayKeyId(),
    razorpayOrderId: order.id,
    amountPaise,
    bonus: bonus && { offerName: bonus.offer.name, bonusPaise: bonus.bonusPaise },
    checkoutPath: `/pay/${order.id}`,
    prefill: { name: user.name, contact: user.phone },
  });
});

// Step 2: Razorpay's checkout reports success. Credited only if Razorpay's signature proves it.
// No sign-in needed: the signature is the proof, and the order already names the customer.
walletRoutes.post('/payments/razorpay/verify', async (req, res) => {
  const body = z
    .object({ razorpay_order_id: z.string().min(1), razorpay_payment_id: z.string().min(1), razorpay_signature: z.string().min(1) })
    .parse(req.body);
  if (!isValidPaymentSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
    throw new HttpError(400, 'This payment could not be verified. If money was taken, it will be refunded by Razorpay.');
  }
  const result = await creditRecharge(body.razorpay_order_id, body.razorpay_payment_id);
  const customer = await db.customer.findUniqueOrThrow({ where: { userId: result.customerId } });
  res.json({
    creditedPaise: result.creditedPaise,
    bonusPaise: result.bonusPaise,
    duplicate: result.duplicate,
    balancePaise: customer.walletBalancePaise,
  });
});
