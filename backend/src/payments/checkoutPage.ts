import { Router } from 'express';
import { db } from '../db.js';
import { razorpayKeyId } from './razorpay.js';

/**
 * Where the page may send the customer back to: the app's own link scheme, Expo Go while developing,
 * and the web app's origins (APP_WEB_ORIGINS, comma separated). Anything else is ignored,
 * so the page cannot be used to bounce people to another site.
 */
export function safeReturnUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  if (/^(worlidairy|exps?):\/\//.test(value)) return value;
  const origins = (process.env.APP_WEB_ORIGINS ?? 'http://localhost:8081').split(',').map((o) => o.trim());
  try {
    return origins.includes(new URL(value).origin) ? value : null;
  } catch {
    return null;
  }
}

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
// Safe to put inside a <script> tag.
const json = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const checkoutPage = Router();

// Razorpay's checkout for a recharge order made by POST /customer/wallet/recharges.
// The phone app opens this in the in-app browser, the web app redirects here.
// On success the page asks the server to verify and credit, then returns to `return` with ?status=paid.
checkoutPage.get('/pay/:razorpayOrderId', async (req, res) => {
  const order = await db.paymentOrder.findUnique({
    where: { razorpayOrderId: String(req.params.razorpayOrderId) },
    include: { customer: { include: { user: true } }, offer: true },
  });
  if (!order) return res.status(404).type('html').send('<p>This payment link is not valid.</p>');

  const config = {
    key: razorpayKeyId(),
    orderId: order.razorpayOrderId,
    amount: order.amountPaise,
    paid: Boolean(order.razorpayPaymentId),
    prefill: { name: order.customer.user.name, contact: order.customer.user.phone },
    returnUrl: safeReturnUrl(req.query.return),
  };
  const amount = escape(rupees(order.amountPaise));
  // The bonus picked when the order was made: shown before paying, credited with the payment.
  const bonus =
    order.offer && order.bonusPaise > 0
      ? `<p class="bonus">+ ${escape(rupees(order.bonusPaise))} bonus credit<br><small>${escape(order.offer.name)}</small></p>`
      : '';

  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pay ${amount} · Worli Dairy</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         background: #f6faff; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #1b2240; }
  .card { background: #fff; border-radius: 24px; padding: 28px 24px; width: min(360px, 88vw); text-align: center;
          box-shadow: 0 6px 20px rgba(27, 34, 64, 0.08); }
  .brand { font-weight: 800; font-size: 20px; margin: 0; }
  .label { color: #6b7088; margin: 6px 0 18px; }
  .amount { font-size: 40px; font-weight: 800; margin: 0 0 20px; }
  .bonus { margin: -8px 0 20px; padding: 10px; border-radius: 14px; background: #e3f7ea; color: #1f7a45; font-weight: 700; }
  .bonus small { font-weight: 500; }
  button, a.button { display: block; width: 100%; box-sizing: border-box; border: 0; border-radius: 999px; padding: 15px;
           font-size: 16px; font-weight: 700; cursor: pointer; text-decoration: none; color: #1b2240; }
  button { background: #ffd43b; }
  a.button { background: #fff; border: 1.5px solid #e6ecf5; margin-top: 10px; }
  #status { min-height: 22px; margin: 14px 0 0; color: #6b7088; }
  .test { margin-top: 18px; font-size: 13px; color: #6b7088; background: #fff4c7; border-radius: 12px; padding: 10px; }
</style>
</head>
<body>
<div class="card">
  <p class="brand">Worli Dairy</p>
  <p class="label">Wallet recharge</p>
  <p class="amount">${amount}</p>
  ${bonus}
  <button id="pay">Pay ${amount}</button>
  <a class="button" id="back" href="#">Back to the app</a>
  <p id="status"></p>
  <p class="test">Test mode: no real money is taken. Use card 4111 1111 1111 1111 or UPI ID success@razorpay.</p>
</div>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
  const config = ${json(config)};
  const statusLine = document.getElementById('status');
  const payButton = document.getElementById('pay');
  const say = (text) => { statusLine.textContent = text; };

  function goBack(status) {
    if (!config.returnUrl) return say(status === 'paid' ? 'Paid. You can close this page.' : 'You can close this page.');
    const url = new URL(config.returnUrl);
    url.searchParams.set('status', status);
    location.href = url.toString();
  }
  document.getElementById('back').onclick = (e) => { e.preventDefault(); goBack('cancelled'); };

  async function verify(response) {
    payButton.disabled = true;
    say('Confirming your payment…');
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await fetch('/payments/razorpay/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(response),
        });
        const body = await res.json().catch(() => ({}));
        if (res.ok) { say('Paid. Taking you back…'); return goBack('paid'); }
        if (res.status < 500) { payButton.disabled = false; return say(body.error || 'The payment could not be verified.'); }
      } catch (e) {}
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
    say('Your payment went through but we could not confirm it yet. Your wallet will update shortly.');
  }

  function open() {
    if (config.paid) { say('This recharge is already paid.'); return goBack('paid'); }
    const checkout = new Razorpay({
      key: config.key,
      order_id: config.orderId,
      amount: config.amount,
      currency: 'INR',
      name: 'Worli Dairy',
      description: 'Wallet recharge',
      prefill: config.prefill,
      theme: { color: '#ffd43b' },
      handler: verify,
      modal: { ondismiss: () => say('Payment not completed. Tap Pay to try again.') },
    });
    checkout.on('payment.failed', (r) => say((r.error && r.error.description) || 'The payment failed. Please try again.'));
    checkout.open();
  }
  payButton.onclick = open;
  open();
</script>
</body>
</html>`);
});
