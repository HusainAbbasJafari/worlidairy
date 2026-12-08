import * as Linking from 'expo-linking';
import { useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';
import { api, API_URL } from '@/api';
import { useAuth } from '@/auth';
import type { CustomerOffer } from './api';

export type WalletTxnType = 'RECHARGE' | 'DELIVERY' | 'OFFER_BONUS' | 'REWARD' | 'ADMIN_ADJUSTMENT' | 'REFUND';

export interface WalletTxn {
  id: string;
  type: WalletTxnType;
  /** Positive is a credit, negative a deduction. */
  amountPaise: number;
  balanceAfterPaise: number;
  note: string;
  /** What an offer took off this line, for example a delivery at an intro price. */
  savingPaise: number;
  createdAt: string;
}

export interface Coverage {
  daysCovered: number;
  runsOutOn: string | null;
  /** Fewer than 2 coming delivery days are paid for. */
  low: boolean;
}

export interface Wallet {
  balancePaise: number;
  coverage: Coverage;
  minRechargePaise: number;
  maxRechargePaise: number;
  /** Recharge bonuses this customer can still get. */
  rechargeOffers: CustomerOffer[];
  transactions: WalletTxn[];
}

/**
 * The bonus a recharge would get, to show before paying. The server applies the same rule when it
 * makes the order and decides the real bonus; the checkout page shows the one it decided.
 */
export function previewBonus(offers: CustomerOffer[], amountPaise: number): CustomerOffer | null {
  return offers
    .filter((o) => o.type === 'RECHARGE_BONUS' && o.usesLeft > 0 && amountPaise >= (o.minRechargePaise ?? 0))
    .reduce<CustomerOffer | null>((best, o) => (!best || o.valuePaise > best.valuePaise ? o : best), null);
}

/** The wallet, loaded again each time the screen comes into view (for example back from the checkout). */
export function useWallet() {
  const { session } = useAuth();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setWallet(await api<Wallet>('/customer/wallet', { token: session?.token }));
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
  return { wallet, error, reload };
}

/**
 * Pays for a recharge with Razorpay. The server makes the order and fixes the amount; its checkout page
 * verifies the payment on the server and then comes back to the wallet screen with ?status=paid.
 * On the web this leaves the app and returns by redirect. On a phone it opens the in-app browser and
 * resolves when the customer is back: 'paid', or 'closed' if they closed it without paying.
 */
export async function startRecharge(token: string, amountPaise: number): Promise<'paid' | 'closed' | 'redirected'> {
  const order = await api<{ checkoutPath: string }>('/customer/wallet/recharges', { token, body: { amountPaise } });
  const returnUrl = Linking.createURL('/customer/wallet');
  const checkoutUrl = `${API_URL}${order.checkoutPath}?return=${encodeURIComponent(returnUrl)}`;

  if (Platform.OS === 'web') {
    window.location.assign(checkoutUrl);
    return 'redirected';
  }
  const result = await WebBrowser.openAuthSessionAsync(checkoutUrl, returnUrl);
  return result.type === 'success' && Linking.parse(result.url).queryParams?.status === 'paid' ? 'paid' : 'closed';
}
