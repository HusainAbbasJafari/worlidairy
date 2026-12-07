import express, { Router } from 'express';
import { HttpError } from '../errors.js';
import { creditRecharge } from '../wallet/recharge.js';
import { isValidWebhookSignature } from './razorpay.js';

export const razorpayWebhook = Router();

interface PaymentEvent {
  event?: string;
  payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
}

// Razorpay calls this when a payment is captured, even if the customer closed the app before the checkout reported back.
// The signature covers the exact bytes sent, so this route reads the raw body. Razorpay retries until it gets a 2xx,
// and creditRecharge credits each payment once, so retries are harmless.
razorpayWebhook.post('/payments/razorpay/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: 'Webhook is not set up.' });
  const signature = req.header('x-razorpay-signature') ?? '';
  if (!Buffer.isBuffer(req.body) || !isValidWebhookSignature(req.body, signature, secret)) {
    return res.status(400).json({ error: 'Bad signature.' });
  }

  const event = JSON.parse(req.body.toString()) as PaymentEvent;
  const payment = event.payload?.payment?.entity;
  if (!['payment.captured', 'order.paid'].includes(event.event ?? '') || !payment?.id || !payment.order_id) {
    return res.json({ ignored: true });
  }
  try {
    const result = await creditRecharge(payment.order_id, payment.id);
    res.json({ credited: !result.duplicate });
  } catch (e) {
    // Not one of our wallet orders: nothing to do, and no point in Razorpay retrying.
    if (e instanceof HttpError && e.status === 404) return res.json({ ignored: true });
    throw e;
  }
});
