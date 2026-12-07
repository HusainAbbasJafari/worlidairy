// Razorpay in test mode. The key secret stays on the server: the app only ever sees the key id.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../errors.js';

function keys() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new HttpError(503, 'Payments are not set up yet.');
  return { keyId, keySecret };
}

export const razorpayKeyId = () => keys().keyId;

function sameHex(expected: string, given: string) {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

const hmac = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest('hex');

/** The checkout's success callback is genuine only if Razorpay signed "<order id>|<payment id>" with our secret. */
export function isValidPaymentSignature(orderId: string, paymentId: string, signature: string, secret = keys().keySecret) {
  return sameHex(hmac(secret, `${orderId}|${paymentId}`), signature);
}

/** A webhook is genuine only if Razorpay signed its exact raw body with the webhook secret. */
export function isValidWebhookSignature(rawBody: Buffer | string, signature: string, secret: string) {
  return sameHex(hmac(secret, rawBody.toString()), signature);
}

/** Creates the order on Razorpay. The amount is decided here on the server, never by the checkout. */
export async function createRazorpayOrder(amountPaise: number, notes: Record<string, string>): Promise<{ id: string }> {
  const { keyId, keySecret } = keys();
  let response: Response;
  try {
    response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', notes }),
    });
  } catch {
    throw new HttpError(502, 'Could not reach the payment service. Please try again.');
  }
  if (!response.ok) {
    console.error('Razorpay order failed', response.status, await response.text().catch(() => ''));
    throw new HttpError(502, 'The payment service refused the order. Please try again.');
  }
  return (await response.json()) as { id: string };
}
