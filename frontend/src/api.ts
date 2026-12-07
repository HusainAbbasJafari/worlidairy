import Constants from 'expo-constants';

// In development, reach the server on the same computer that serves the app,
// so a phone running Expo Go needs no configuration.
const devHost = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${devHost}:4000`;

export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the server could not be reached. */
    readonly status: number,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, options: { token?: string; body?: object } = {}): Promise<T> {
  const { token, body } = options;
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection.', 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error ?? 'Something went wrong.', response.status);
  return data as T;
}
