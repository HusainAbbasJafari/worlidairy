import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { api } from '@/api';
import { useAuth } from '@/auth';

export interface Product {
  id: string;
  name: string;
  unit: string;
  pricePaise: number;
  imageUrl: string | null;
  /** An uploaded photo, "/images/<id>"; shown instead of the family picture. */
  photoUrl?: string | null;
  description: string;
  highlights: string[];
  /** Only on the catalogue (GET /products), not on products inside orders. */
  rating?: { average: number | null; count: number };
}

export interface OrderLine {
  productId: string;
  quantity: number;
  product: Product;
}

export interface Pause {
  id: string;
  fromDate: string;
  toDate: string;
}

export interface Subscription {
  id: string;
  product: Product;
  frequency: 'DAILY' | 'ALTERNATE' | 'WEEKDAYS';
  weekdays: number[];
  startDate: string;
  quantity: number;
  quantityOnFirstEditable: number;
  pauses: Pause[];
}

export interface AddressParts {
  label: 'Home' | 'Work' | 'Other';
  flat: string;
  building: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

/** An offer this customer can still use, as the server worked it out. */
export interface CustomerOffer {
  id: string;
  name: string;
  type: 'RECHARGE_BONUS' | 'INTRO_PRICE';
  /** RECHARGE_BONUS: the bonus. INTRO_PRICE: the price of one unit. */
  valuePaise: number;
  minRechargePaise: number | null;
  productId: string | null;
  days: number | null;
  endDate: string;
  usesLeft: number;
  /** INTRO_PRICE only: days left of a run already under way; 0 when none is. */
  daysLeft: number;
}

export interface Milestone {
  days: number;
  badge: string;
  rewardPaise: number;
}

export interface Streak {
  /** Delivered days in a row. */
  days: number;
  since: string | null;
  next: Milestone | null;
  badges: (Milestone & { earnedAt: string | null })[];
}

export interface CustomerHome {
  profile: {
    name: string;
    /** The one line riders see. */
    address: string;
    instructions: string;
    /** The parts, to edit. Older customers may have only `address`. */
    addressParts: AddressParts;
    /** The exact spot was pinned with the phone's location. */
    pinned: boolean;
  };
  walletBalancePaise: number;
  /** How many coming delivery days the balance pays for; `low` when fewer than 2. */
  walletCoverage: { daysCovered: number; runsOutOn: string | null; low: boolean };
  cutoffTime: string;
  tomorrow: string;
  /** The first day that can still be changed: tomorrow before the cutoff, the day after from then on. */
  firstEditableDate: string;
  tomorrowOrder: OrderLine[];
  /** Set once tomorrow's order has locked. */
  tomorrowStop: { status: 'PENDING' | 'DELIVERED' | 'NOT_DELIVERED'; reason: string | null; discountPaise: number } | null;
  streak: Streak;
  offers: CustomerOffer[];
  editableOrder: OrderLine[];
  subscriptions: Subscription[];
  addOns: { productId: string; quantity: number; date: string; product: Product }[];
  favouriteIds: string[];
  myRatings: { productId: string; stars: number }[];
  /** Products delivered to this customer at least once; only these can be rated. */
  ratableProductIds: string[];
}

/** Loads the customer's home data, and again each time the screen comes back into view. */
export function useCustomerHome() {
  const { session } = useAuth();
  const [home, setHome] = useState<CustomerHome | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setHome(await api<CustomerHome>('/customer/home', { token: session?.token }));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { home, error, reload };
}

/** Sends a change to the server. Errors are thrown for the screen to show. */
export function useCustomerAction() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);

  const run = async (path: string, method: 'POST' | 'PUT' | 'DELETE', body?: object) => {
    setBusy(true);
    try {
      return await api<{ appliedFrom?: string }>(path, { token: session?.token, method, body });
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

/**
 * One-time extras for the first day that can still be changed.
 * The screen shows a new quantity at once; it is saved after a short pause, one save at a time.
 */
export function useExtras(home: CustomerHome | null, reload: () => Promise<void>) {
  const { session } = useAuth();
  const [pending, setPending] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const queue = useRef(Promise.resolve());
  const day = home?.firstEditableDate ?? '';

  const booked = (productId: string) => home?.addOns.find((a) => a.productId === productId && a.date === day)?.quantity ?? 0;
  const quantityOf = (productId: string) => pending[productId] ?? booked(productId);

  const save = async (productId: string, quantity: number) => {
    try {
      await api('/customer/addons', { token: session?.token, method: 'PUT', body: { productId, date: day, quantity } });
      await reload();
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
    // Keep a newer number the customer picked while this one was saving.
    setPending(({ [productId]: shown, ...rest }) => (shown === undefined || shown === quantity ? rest : { ...rest, [productId]: shown }));
  };

  const setQuantity = (productId: string, quantity: number) => {
    setPending((p) => ({ ...p, [productId]: quantity }));
    clearTimeout(timers.current[productId]);
    timers.current[productId] = setTimeout(() => {
      queue.current = queue.current.then(() => save(productId, quantity));
    }, 500);
  };

  return { day, quantityOf, setQuantity, error };
}

/** The active product catalogue. */
export function useProducts() {
  const { session } = useAuth();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setProducts((await api<{ products: Product[] }>('/products', { token: session?.token })).products);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { products, error, reload };
}
