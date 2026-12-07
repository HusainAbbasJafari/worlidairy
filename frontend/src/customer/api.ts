import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from '@/api';
import { useAuth } from '@/auth';

export interface Product {
  id: string;
  name: string;
  unit: string;
  pricePaise: number;
  imageUrl: string | null;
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

export interface CustomerHome {
  profile: { name: string; address: string; instructions: string };
  walletBalancePaise: number;
  cutoffTime: string;
  tomorrow: string;
  /** The first day that can still be changed: tomorrow before the cutoff, the day after from then on. */
  firstEditableDate: string;
  tomorrowOrder: OrderLine[];
  editableOrder: OrderLine[];
  subscriptions: Subscription[];
  addOns: { productId: string; quantity: number; date: string; product: Product }[];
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
