import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { db } from '../db.js';
import { decodeImage } from './decode.js';

export const imageRoutes = Router();

/** The path a stored photo is served at. Products and profiles keep this, never the bytes. */
export const imagePath = (id: string) => `/images/${id}`;
export const IMAGE_PATH = /^\/images\/[a-z0-9]{20,40}$/;

const upload = z.object({ data: z.string().min(1, 'Pick a photo.') });

async function store(base64: string, uploadedBy: string) {
  const { contentType, data } = decodeImage(base64);
  const image = await db.imageFile.create({ data: { contentType, data: new Uint8Array(data), uploadedBy }, select: { id: true } });
  return imagePath(image.id);
}

// A product photo. The admin then saves the product with this url as its photoUrl.
imageRoutes.post('/admin/images', requireUser('ADMIN'), async (req, res) => {
  const { data } = upload.parse(req.body);
  res.status(201).json({ url: await store(data, res.locals.user.id) });
});

// Anyone's own profile picture. The old one is deleted.
imageRoutes.post('/me/avatar', requireUser(), async (req, res) => {
  const { data } = upload.parse(req.body);
  const user = res.locals.user;
  const avatarUrl = await store(data, user.id);
  const before = await db.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
  await db.user.update({ where: { id: user.id }, data: { avatarUrl } });
  await removeOwn(before?.avatarUrl ?? null, user.id);
  res.status(201).json({ avatarUrl });
});

imageRoutes.delete('/me/avatar', requireUser(), async (_req, res) => {
  const user = res.locals.user;
  const before = await db.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
  await db.user.update({ where: { id: user.id }, data: { avatarUrl: null } });
  await removeOwn(before?.avatarUrl ?? null, user.id);
  res.json({ avatarUrl: null });
});

/** Deletes a photo this person uploaded, once nothing points at it any more. */
async function removeOwn(url: string | null, uploadedBy: string) {
  if (!url || !IMAGE_PATH.test(url)) return;
  await db.imageFile.deleteMany({ where: { id: url.slice('/images/'.length), uploadedBy } });
}

// Public, like any picture on a website. Ids are random, and a stored photo never changes, so it can be cached for good.
imageRoutes.get('/images/:id', async (req, res) => {
  const image = await db.imageFile.findUnique({ where: { id: String(req.params.id) } });
  if (!image) return res.status(404).json({ error: 'Photo not found.' });
  res
    .set({
      'Content-Type': image.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    })
    .send(Buffer.from(image.data));
});
