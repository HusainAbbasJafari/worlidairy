import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, ApiError } from '@/api';
import { useAuth } from '@/auth';

export type StopStatus = 'PENDING' | 'DELIVERED' | 'NOT_DELIVERED';
export type Reason = 'CUSTOMER_UNAVAILABLE' | 'GATE_LOCKED' | 'ADDRESS_NOT_FOUND';

export interface Stop {
  id: string;
  routeOrder: number;
  status: StopStatus;
  reason: string | null;
  markedAt: string | null;
  customer: { name: string; phone: string; address: string; instructions: string; latitude: number | null; longitude: number | null };
  items: { productId: string; name: string; unit: string; imageUrl: string | null; photoUrl?: string | null; quantity: number }[];
  /** True while the latest change to this stop is still waiting to reach the server. */
  waiting?: boolean;
}

export interface Route {
  date: string;
  serverTime: string;
  lockoutTime: string;
  lockoutAt: string;
  lockedOut: boolean;
  stops: Stop[];
  load: { productId: string; name: string; unit: string; imageUrl: string | null; photoUrl?: string | null; quantity: number }[];
}

/** A tap on Delivered / Not delivered, kept on the phone until the server has answered it. */
interface QueuedAction {
  clientActionId: string;
  deliveryId: string;
  type: 'DELIVERED' | 'NOT_DELIVERED';
  reason?: Reason;
  latitude?: number;
  longitude?: number;
  takenAt: string;
  /** performance.now() at the tap: time since the app started, which changing the phone's clock does not move. */
  tappedAt: number;
  /** Which run of the app took it. After a restart, tappedAt means nothing. */
  run: string;
}

interface ActionResult {
  clientActionId: string;
  accepted: boolean;
  message: string;
  retry?: boolean;
}

const RUN = Crypto.randomUUID();

/** GPS for proof of delivery. Gives up after 5 seconds rather than keep the rider waiting. */
async function currentPosition() {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);
    return fix ?? (await Location.getLastKnownPositionAsync());
  } catch {
    return null;
  }
}

/** The rider's route, kept on the phone, and a queue of actions that syncs whenever the server can be reached. */
export function useRider() {
  const { session } = useAuth();
  const token = session?.token;
  const riderId = session?.user.id ?? '';
  const routeKey = `rider-route:${riderId}`;
  const queueKey = `rider-queue:${riderId}`;

  const [route, setRoute] = useState<Route | null>(null);
  const [queue, setQueue] = useState<QueuedAction[]>([]);
  const queueRef = useRef<QueuedAction[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [error, setError] = useState('');
  /** Server clock minus phone clock, so the lockout countdown follows the server. */
  const [offsetMs, setOffsetMs] = useState(0);
  const sending = useRef(false);

  const saveQueue = useCallback(
    async (next: QueuedAction[]) => {
      queueRef.current = next;
      setQueue(next);
      await AsyncStorage.setItem(queueKey, JSON.stringify(next));
    },
    [queueKey],
  );

  const load = useCallback(async () => {
    try {
      const fresh = await api<Route>('/rider/route', { token });
      setOffsetMs(Date.parse(fresh.serverTime) - Date.now());
      setRoute(fresh);
      setOnline(true);
      setError('');
      await AsyncStorage.setItem(routeKey, JSON.stringify(fresh));
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOnline(false);
      else setError((e as Error).message);
    }
  }, [token, routeKey]);

  const sync = useCallback(async () => {
    if (sending.current || queueRef.current.length === 0) return;
    sending.current = true;
    setSyncing(true);
    const batch = queueRef.current;
    try {
      const { results } = await api<{ results: ActionResult[] }>('/rider/actions', {
        token,
        body: {
          actions: batch.map(({ tappedAt, run, ...action }) => ({
            ...action,
            // How long ago it was tapped, by the clock the rider cannot change. Only valid in the same run of the app.
            ...(run === RUN && { ageMs: Math.max(0, Math.round(performance.now() - tappedAt)) }),
          })),
        },
      });
      setOnline(true);
      const answered = new Set(results.filter((r) => !r.retry).map((r) => r.clientActionId));
      const refused = results.filter((r) => !r.accepted && !r.retry);
      if (refused.length) setProblems((p) => [...p, ...refused.map((r) => r.message)]);
      // Taps made while this batch was on its way stay in the queue, and go out next.
      await saveQueue(queueRef.current.filter((a) => !answered.has(a.clientActionId)));
      if (queueRef.current.some((a) => !batch.includes(a))) setTimeout(() => sync(), 0);
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOnline(false);
      else setError((e as Error).message);
    } finally {
      sending.current = false;
      setSyncing(false);
    }
    await load();
  }, [token, saveQueue, load]);

  const mark = async (stop: Stop, type: 'DELIVERED' | 'NOT_DELIVERED', reason?: Reason) => {
    const tappedAt = performance.now();
    const takenAt = new Date().toISOString();
    const fix = await currentPosition();
    await saveQueue([
      ...queueRef.current,
      {
        clientActionId: Crypto.randomUUID(),
        deliveryId: stop.id,
        type,
        reason,
        latitude: fix?.coords.latitude,
        longitude: fix?.coords.longitude,
        takenAt,
        tappedAt,
        run: RUN,
      },
    ]);
    sync();
  };

  // Start from what the phone has saved, so the route opens without network, then sync and refresh.
  useEffect(() => {
    if (!riderId) return;
    (async () => {
      const [savedRoute, savedQueue] = await Promise.all([AsyncStorage.getItem(routeKey), AsyncStorage.getItem(queueKey)]);
      if (savedRoute) setRoute(JSON.parse(savedRoute));
      if (savedQueue) {
        queueRef.current = JSON.parse(savedQueue);
        setQueue(queueRef.current);
      }
      await load();
      await sync();
    })();
  }, [riderId, routeKey, queueKey, load, sync]);

  // Keep trying while actions are waiting, and when the app comes back to the front.
  useEffect(() => {
    const timer = setInterval(() => queueRef.current.length && sync(), 10_000);
    const listener = AppState.addEventListener('change', (state) => state === 'active' && (sync(), load()));
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [sync, load]);

  // The screen shows each stop as the rider left it, even before the server has heard.
  const stops = (route?.stops ?? []).map((stop) => {
    const latest = queue.filter((a) => a.deliveryId === stop.id).at(-1);
    return latest ? { ...stop, status: latest.type, reason: latest.reason ?? null, markedAt: latest.takenAt, waiting: true } : stop;
  });

  return {
    route,
    stops,
    waiting: queue.length,
    online,
    syncing,
    problems,
    dismissProblems: () => setProblems([]),
    error,
    offsetMs,
    mark,
    refresh: async () => {
      await sync();
      await load();
    },
  };
}
