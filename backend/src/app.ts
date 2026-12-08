import compression from 'compression';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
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
  // The host (Render) sits in front as a proxy: the client's address is in X-Forwarded-For.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(requestLog);
  // JSON shrinks to about a fifth over slow mobile networks. Photos are already compressed and are left alone.
  app.use(compression());
  // The app signs in with a token in a header, never a cookie, so any origin may call the API.
  app.use(cors());
  // Before the JSON parser: the webhook signature is checked against the raw body.
  app.use(razorpayWebhook);
  // Photo uploads arrive as base64, so they get a bigger limit than everything else (100 kB).
  app.use(['/admin/images', '/me/avatar'], express.json({ limit: '2.5mb' }));
  app.use(express.json());

  // The bare address, if someone opens it in a browser: this is the API the app talks to.
  app.get('/', (_req, res) => {
    res.json({ name: 'Worli Dairy API', ok: true, health: '/health' });
  });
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

function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
}

/** One line per request, for the host's logs: method, path (without the query, which can hold search terms), status, time. */
function requestLog(req: Request, res: Response, next: NextFunction) {
  if (req.path === '/health' || process.env.NODE_ENV === 'test') return next();
  const start = performance.now();
  res.on('finish', () => {
    console.log(`${req.method} ${req.path} ${res.statusCode} ${Math.round(performance.now() - start)}ms`);
  });
  next();
}
