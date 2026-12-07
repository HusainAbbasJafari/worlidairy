import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from '@/api';
import { useAuth } from '@/auth';

/**
 * Loads an admin endpoint when the screen comes into view, and again every `pollMs` while it stays in view,
 * so the numbers follow what customers and riders are doing.
 */
export function useAdmin<T>(path: string, pollMs?: number) {
  const { session } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setData(await api<T>(path, { token: session?.token }));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [path, session]);

  useFocusEffect(
    useCallback(() => {
      reload();
      if (!pollMs) return;
      const timer = setInterval(reload, pollMs);
      return () => clearInterval(timer);
    }, [reload, pollMs]),
  );
  return { data, error, reload };
}

/** Sends a change. Errors are thrown for the screen to show. */
export function useAdminSend() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const send = async <T = unknown>(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: object) => {
    setBusy(true);
    try {
      return await api<T>(path, { token: session?.token, method, body });
    } finally {
      setBusy(false);
    }
  };
  return { send, busy };
}

export interface RouteCounts {
  delivered: number;
  pending: number;
  notDelivered: number;
  reasons: Record<string, number>;
  heldBack: number;
  revenuePaise: number;
  deliveredRate: number | null;
}

export interface Today {
  date: string;
  serverTime: string;
  lockoutTime: string;
  lockoutAt: string;
  lockedOut: boolean;
  total: RouteCounts;
  routes: (RouteCounts & { riderId: string | null; name: string; phone: string | null; lastMarkedAt: string | null })[];
}

export interface RefusedAction {
  id: string;
  rider: string;
  customer: string;
  date: string | null;
  stopStatus: string | null;
  stopReason: string | null;
  deviceTime: string;
  receivedAt: string;
  message: string;
}

export interface DemandLine {
  productId: string;
  name: string;
  unit: string;
  imageUrl: string | null;
  quantity: number;
  customers: number;
}

export interface Demand {
  date: string;
  locked: boolean;
  cutoffTime: string;
  lines: DemandLine[];
  stops: number;
  totalPaise: number;
  heldBack: DemandLine[];
  heldBackStops: number;
}

export interface AdminSubscription {
  id: string;
  product: { id: string; name: string; unit: string; pricePaise: number };
  frequency: 'DAILY' | 'ALTERNATE' | 'WEEKDAYS';
  weekdays: number[];
  startDate: string;
  quantity: number;
  pausedOnNext: boolean;
  quantityOnNext: number;
}

export interface AdminCustomer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string;
  instructions: string;
  walletBalancePaise: number;
  rider: { id: string; name: string } | null;
  routeOrder: number;
  subscriptions: AdminSubscription[];
}

export interface RouteStop {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string;
}

export interface Riders {
  riders: { id: string; name: string; phone: string; customers: RouteStop[] }[];
  unassigned: RouteStop[];
}

export interface AdminProduct {
  id: string;
  name: string;
  unit: string;
  pricePaise: number;
  imageUrl: string | null;
  active: boolean;
  sortOrder: number;
  description: string;
  highlights: string[];
  subscribers: number;
}

export const reasonLabels: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: 'Customer unavailable',
  GATE_LOCKED: 'Gate locked',
  ADDRESS_NOT_FOUND: 'Address not found',
  MISSED_WINDOW: 'Missed window',
  LOW_BALANCE: 'Low balance',
};
