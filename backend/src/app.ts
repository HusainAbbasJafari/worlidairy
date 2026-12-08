import cors from 'cors';
import express from 'express';
import { offerRoutes } from './admin/offers.js';
import { operationsRoutes } from './admin/operations.js';
import { peopleRoutes } from './admin/people.js';
import { productRoutes } from './admin/products.js';
import { authRoutes } from './auth/routes.js';
import { customerRoutes } from './customer/routes.js';
import { errorHandler, notFound } from './errors.js';
import { imageRoutes } from './images/routes.js';
import { checkoutPage } from './payments/checkoutPage.js';
import { razorpayWebhook } from './payments/webhook.js';
import { riderRoutes } from './rider/routes.js';
import { walletRoutes } from './wallet/routes.js';

export function createApp() {
  const app = express();
  app.use(cors());
  // Before the JSON parser: the webhook signature is checked against the raw body.
  app.use(razorpayWebhook);
  // Photo uploads arrive as base64, so they get a bigger limit than everything else (100 kB).
  app.use(['/admin/images', '/me/avatar'], express.json({ limit: '2.5mb' }));
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ ok: true, serverTime: new Date().toISOString() });
  });
  app.use(authRoutes);
  app.use(customerRoutes);
  app.use(riderRoutes);
  app.use(walletRoutes);
  app.use(operationsRoutes);
  app.use(productRoutes);
  app.use(peopleRoutes);
  app.use(offerRoutes);
  app.use(imageRoutes);
  app.use(checkoutPage);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
