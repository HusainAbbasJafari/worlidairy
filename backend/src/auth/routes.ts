import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { HttpError } from '../errors.js';
import type { User } from '../generated/prisma/client.js';
import { limited } from './attempts.js';
import { requireUser } from './middleware.js';
import { checkPassword, hashPassword, passwordProblem } from './password.js';
import { normalizePhone } from './phone.js';
import { isDuplicateKey } from '../transactions.js';
import { verifyGoogleIdToken } from './google.js';
import { createToken } from './token.js';

// No SMS or email provider: every phone number and email address uses this code. See README.
export const MOCK_OTP = '123456';

export const phone = z
  .string()
  .transform(normalizePhone)
  .refine((value) => value !== null, 'Enter a valid 10-digit mobile number.');

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address.'));

export const publicUser = ({ id, name, phone, email, role, passwordHash, googleId, avatarUrl }: User) => ({
  id,
  name,
  phone,
  email,
  role,
  avatarUrl,
  hasPassword: Boolean(passwordHash),
  hasGoogle: Boolean(googleId),
});

const signedIn = (user: User) => ({ token: createToken(user.id), user: publicUser(user) });

export function assertCode(code: string) {
  if (code !== MOCK_OTP) throw new HttpError(401, 'That code is not correct.');
}

// A new account from sign-in is always a customer. Riders and admins are only added by an admin,
// and can use email or Google only once that email is on their account.
const newCustomer = { name: 'New Customer', customer: { create: {} } };

export const authRoutes = Router();

authRoutes.post('/auth/request-otp', (req, res) => {
  z.object({ phone }).parse(req.body);
  // A real app would send an SMS here.
  res.json({ ok: true });
});

authRoutes.post('/auth/verify-otp', async (req, res) => {
  const body = z.object({ phone, otp: z.string() }).parse(req.body);
  await limited(`phone:${body.phone}`, () => assertCode(body.otp));
  const user = await db.user.upsert({ where: { phone: body.phone! }, update: {}, create: { phone: body.phone!, ...newCustomer } });
  res.json(signedIn(user));
});

authRoutes.post('/auth/email/request-code', (req, res) => {
  z.object({ email }).parse(req.body);
  // A real app would email the code here.
  res.json({ ok: true });
});

// Sign in, or sign up, with a code sent to the email address. Also the way back in after a forgotten password.
authRoutes.post('/auth/email/verify', async (req, res) => {
  const body = z.object({ email, code: z.string() }).parse(req.body);
  await limited(`email:${body.email}`, () => assertCode(body.code));
  const user = await db.user.upsert({ where: { email: body.email }, update: {}, create: { email: body.email, ...newCustomer } });
  res.json(signedIn(user));
});

authRoutes.post('/auth/password', async (req, res) => {
  const body = z.object({ email, password: z.string().max(128) }).parse(req.body);
  // The same answer whether the email is unknown or the password is wrong, so it does not reveal who has an account.
  const user = await limited(`password:${body.email}`, async () => {
    const found = await db.user.findUnique({ where: { email: body.email } });
    if (!found?.passwordHash || !(await checkPassword(body.password, found.passwordHash))) {
      throw new HttpError(401, 'Email or password is not correct. No password yet? Sign in with an email code instead.');
    }
    return found;
  });
  res.json(signedIn(user));
});

// "Continue with Google". The same Google account always reaches the same user. A first Google sign-in joins
// the account that already has that (Google-verified) email, staff included; otherwise it makes a new customer.
authRoutes.post('/auth/google', async (req, res) => {
  const { idToken } = z.object({ idToken: z.string().min(20).max(5000) }).parse(req.body);
  const google = await verifyGoogleIdToken(idToken);
  const signInWithGoogle = async () => {
    const known = await db.user.findUnique({ where: { googleId: google.googleId } });
    if (known) return known;
    const sameEmail = await db.user.findUnique({ where: { email: google.email } });
    if (sameEmail) return db.user.update({ where: { id: sameEmail.id }, data: { googleId: google.googleId } });
    return db.user.create({ data: { email: google.email, googleId: google.googleId, ...newCustomer, name: google.name ?? newCustomer.name } });
  };
  try {
    res.json(signedIn(await signInWithGoogle()));
  } catch (e) {
    // Two taps at once: the other one created the account first.
    if (!isDuplicateKey(e)) throw e;
    res.json(signedIn(await signInWithGoogle()));
  }
});

authRoutes.get('/me', requireUser(), (_req, res) => {
  res.json({ user: publicUser(res.locals.user) });
});

/** Gives the signed-in user a sign-in detail (phone or email), refusing one that belongs to someone else. */
async function claim(user: User, data: { phone: string } | { email: string }) {
  const owner = await db.user.findUnique({ where: data });
  if (owner && owner.id !== user.id) {
    throw new HttpError(409, `This ${'phone' in data ? 'number' : 'email'} is already used by another account. Sign in with it instead.`);
  }
  return db.user.update({ where: { id: user.id }, data });
}

// Add or change the phone number, verified with a code. Customers need one before their first order.
authRoutes.post('/me/phone', requireUser(), async (req, res) => {
  const body = z.object({ phone, otp: z.string() }).parse(req.body);
  await limited(`phone:${body.phone}`, () => assertCode(body.otp));
  res.json({ user: publicUser(await claim(res.locals.user, { phone: body.phone! })) });
});

// Add or change the email address, verified with a code.
authRoutes.post('/me/email', requireUser(), async (req, res) => {
  const body = z.object({ email, code: z.string() }).parse(req.body);
  await limited(`email:${body.email}`, () => assertCode(body.code));
  res.json({ user: publicUser(await claim(res.locals.user, { email: body.email })) });
});

// Set or change the password used with the email address.
authRoutes.put('/me/password', requireUser(), async (req, res) => {
  const { password } = z.object({ password: z.string() }).parse(req.body);
  const user: User = res.locals.user;
  if (!user.email) throw new HttpError(400, 'Add your email first: you sign in with your email and this password.');
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);
  const updated = await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
  res.json({ user: publicUser(updated) });
});
