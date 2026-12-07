import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import type { User } from '../generated/prisma/client.js';
import { requireUser } from './middleware.js';
import { normalizePhone } from './phone.js';
import { createToken } from './token.js';

// No SMS provider: every phone number uses this code. See README.
export const MOCK_OTP = '123456';

const phone = z
  .string()
  .transform(normalizePhone)
  .refine((value) => value !== null, 'Enter a valid 10-digit mobile number.');

const publicUser = ({ id, name, phone, role }: User) => ({ id, name, phone, role });

export const authRoutes = Router();

authRoutes.post('/auth/request-otp', (req, res) => {
  z.object({ phone }).parse(req.body);
  // A real app would send an SMS here.
  res.json({ ok: true });
});

authRoutes.post('/auth/verify-otp', async (req, res) => {
  const body = z.object({ phone, otp: z.string() }).parse(req.body);
  if (body.otp !== MOCK_OTP) return res.status(401).json({ error: 'That code is not correct.' });

  // An unknown number becomes a new customer. Riders and admins are only added by an admin.
  const user = await db.user.upsert({
    where: { phone: body.phone! },
    update: {},
    create: { phone: body.phone!, name: 'New Customer', customer: { create: {} } },
  });
  res.json({ token: createToken(user.id), user: publicUser(user) });
});

authRoutes.get('/me', requireUser(), (_req, res) => {
  res.json({ user: publicUser(res.locals.user) });
});
