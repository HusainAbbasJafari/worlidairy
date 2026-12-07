import type { Product } from '@/customer/api';
import { pastels } from '@/theme';

// Display copy per product family. A product's imageUrl names its family.
export const families = {
  milk: {
    label: 'Milk',
    tint: pastels.sky,
    about: 'Desi A2 cow milk from our farm, bottled in glass the same morning. Not homogenised, no antibiotics, nothing added.',
    highlights: ['A2 protein', 'Glass bottle', 'Bottled at dawn'],
  },
  curd: {
    label: 'Curd',
    tint: pastels.lavender,
    about: 'Thick curd set overnight from our A2 milk. Mild, creamy and good with every meal.',
    highlights: ['Set overnight', 'No thickeners'],
  },
  paneer: {
    label: 'Paneer',
    tint: pastels.butter,
    about: 'Soft buffalo-milk paneer, made in small batches so it reaches you fresh.',
    highlights: ['Made daily', 'High protein'],
  },
  ghee: {
    label: 'Ghee',
    tint: pastels.peach,
    about: 'Bilona ghee: churned from curd the traditional way, then slow-cooked for a rich, nutty aroma.',
    highlights: ['Bilona method', 'Small batch'],
  },
  butter: {
    label: 'Butter',
    tint: pastels.mint,
    about: 'Unsalted white butter, churned from A2 curd. Spread it, cook with it, or make your own ghee.',
    highlights: ['Unsalted', 'Hand-churned'],
  },
  yogurt: {
    label: 'Yogurt',
    tint: pastels.rose,
    about: 'Strawberry protein yogurt, a quick and filling snack made with our milk.',
    highlights: ['High protein', 'Real fruit'],
  },
};

export type Family = keyof typeof families;

export const familyOf = (product: Product) => families[(product.imageUrl ?? 'milk') as Family] ?? families.milk;
