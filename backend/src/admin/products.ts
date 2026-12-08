import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { IMAGE_PATH } from '../images/routes.js';

export const productRoutes = Router();
const adminOnly = requireUser('ADMIN');

/** The product photos bundled in the app. A product names one of these families. */
export const PRODUCT_FAMILIES = ['milk', 'curd', 'paneer', 'ghee', 'butter', 'yogurt'] as const;

const fields = {
  name: z.string().trim().min(2, 'Enter the product name.').max(60),
  unit: z.string().trim().min(1, 'Enter the pack size, for example 500 ml.').max(20),
  pricePaise: z.number().int().min(100, 'The price must be at least ₹1.').max(10_000_00, 'The price looks too high.'),
  imageUrl: z.enum(PRODUCT_FAMILIES, 'Pick a product family.'),
  // An uploaded photo (POST /admin/images), or null for the family's built-in picture.
  photoUrl: z.string().regex(IMAGE_PATH, 'Upload the photo again.').nullable(),
  description: z.string().trim().max(600),
  highlights: z.array(z.string().trim().min(1).max(30)).max(6),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
};
const newProduct = z.object({
  ...fields,
  description: fields.description.default(''),
  highlights: fields.highlights.default([]),
  photoUrl: fields.photoUrl.default(null),
  active: fields.active.default(true),
  sortOrder: fields.sortOrder.optional(),
});
// Only the fields sent are changed; nothing is filled in with a default.
const productChange = z.object(fields).partial();

// Every product, inactive ones too, with how many customers subscribe to each.
productRoutes.get('/admin/products', adminOnly, async (_req, res) => {
  const [products, subscribers] = await Promise.all([
    db.product.findMany({ orderBy: [{ active: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }] }),
    db.subscription.groupBy({ by: ['productId'], where: { endDate: null }, _count: { _all: true } }),
  ]);
  res.json({
    families: PRODUCT_FAMILIES,
    products: products.map((p) => ({ ...p, subscribers: subscribers.find((s) => s.productId === p.id)?._count._all ?? 0 })),
  });
});

productRoutes.post('/admin/products', adminOnly, async (req, res) => {
  const body = newProduct.parse(req.body);
  const last = await db.product.aggregate({ _max: { sortOrder: true } });
  const created = await db.product.create({ data: { ...body, sortOrder: body.sortOrder ?? (last._max.sortOrder ?? 0) + 1 } });
  res.status(201).json({ product: created });
});

// A new price applies to orders that have not locked yet. Locked stops keep the price they locked at.
// An inactive product leaves the catalogue; existing subscriptions to it carry on until changed.
productRoutes.put('/admin/products/:id', adminOnly, async (req, res) => {
  const body = productChange.parse(req.body);
  const id = String(req.params.id);
  if (!(await db.product.findUnique({ where: { id } }))) throw new HttpError(404, 'Product not found.');
  const updated = await db.product.update({ where: { id }, data: body });
  res.json({ product: updated });
});
