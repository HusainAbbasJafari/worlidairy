import { createHmac } from 'node:crypto';
import { expect, test } from 'vitest';
import { isValidPaymentSignature, isValidWebhookSignature } from '../src/payments/razorpay.js';

const secret = 'test-secret';
const sign = (text: string) => createHmac('sha256', secret).update(text).digest('hex');

test('accepts the signature Razorpay makes for "<order>|<payment>"', () => {
  expect(isValidPaymentSignature('order_1', 'pay_1', sign('order_1|pay_1'), secret)).toBe(true);
});

test('refuses a signature for a different payment or order', () => {
  expect(isValidPaymentSignature('order_1', 'pay_2', sign('order_1|pay_1'), secret)).toBe(false);
  expect(isValidPaymentSignature('order_2', 'pay_1', sign('order_1|pay_1'), secret)).toBe(false);
});

test('refuses a signature made with another secret, or junk', () => {
  const other = createHmac('sha256', 'other').update('order_1|pay_1').digest('hex');
  expect(isValidPaymentSignature('order_1', 'pay_1', other, secret)).toBe(false);
  expect(isValidPaymentSignature('order_1', 'pay_1', '', secret)).toBe(false);
  expect(isValidPaymentSignature('order_1', 'pay_1', 'abc', secret)).toBe(false);
});

test('a webhook is checked against its exact body', () => {
  const body = '{"event":"payment.captured"}';
  expect(isValidWebhookSignature(Buffer.from(body), sign(body), secret)).toBe(true);
  expect(isValidWebhookSignature(Buffer.from(`${body} `), sign(body), secret)).toBe(false);
});
