import type { Product } from '@/customer/api';
import { pastels } from '@/theme';

// Look per product family. A product's imageUrl names its family. Descriptions come from the server.
export const families = {
  milk: { label: 'Milk', tint: pastels.sky },
  curd: { label: 'Curd', tint: pastels.lavender },
  paneer: { label: 'Paneer', tint: pastels.butter },
  ghee: { label: 'Ghee', tint: pastels.peach },
  butter: { label: 'Butter', tint: pastels.mint },
  yogurt: { label: 'Yogurt', tint: pastels.rose },
};

export type Family = keyof typeof families;

export const familyOf = (product: Product) => families[(product.imageUrl ?? 'milk') as Family] ?? families.milk;
