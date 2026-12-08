import Constants from 'expo-constants';

// In development, reach the server on the same computer that serves the app,
// so a phone running Expo Go needs no configuration.
const devHost = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${devHost}:4000`;

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server could not be reached. */
    readonly status: number,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

// A request on a dead mobile connection can hang for minutes. The free server host sleeps when idle
// and takes up to a minute to wake, so the limit is generous.
const TIMEOUT_MS = 60_000;

export async function api<T>(
  path: string,
  options: { token?: string; body?: object; method?: Method } = {},
): Promise<T> {
  const { token, body } = options;
  const method = options.method ?? (body ? 'POST' : 'GET');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timer);
    // Status 0 either way: the rider app keeps the action queued and tries again.
    throw new ApiError(
      controller.signal.aborted ? 'The server took too long to answer. Please try again.' : 'Cannot reach the server. Check your connection.',
      0,
    );
  }

  // The timer keeps running while the body arrives: a connection can stall half-way.
  const data = await response.json().catch(() => null);
  clearTimeout(timer);
  if (!response.ok) throw new ApiError(data?.error ?? 'Something went wrong.', response.status);
  // Every answer is JSON: one that cannot be read was cut off, and is never passed on as empty data.
  if (data === null) throw new ApiError('The answer from the server was cut off. Please try again.', 0);
  return data as T;
}
