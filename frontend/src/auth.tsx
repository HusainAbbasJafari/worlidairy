import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';
import { storage } from './storage';

export interface User {
  id: string;
  name: string;
  /** Missing for someone who joined with email or Google and has not added a number yet. */
  phone: string | null;
  email: string | null;
  role: 'CUSTOMER' | 'RIDER' | 'ADMIN';
  hasPassword?: boolean;
  hasGoogle?: boolean;
  /** "/images/<id>": a profile picture they uploaded. */
  avatarUrl?: string | null;
}

interface Session {
  token: string;
  user: User;
}

interface Auth {
  session: Session | null;
  loading: boolean;
  signIn: (session: Session) => Promise<void>;
  signOut: () => Promise<void>;
  /** Saves a newer copy of the signed-in user, after they add a phone, email or password. */
  updateUser: (user: User) => Promise<void>;
}

const KEY = 'session';
const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const signIn = async (next: Session) => {
    await storage.set(KEY, JSON.stringify(next));
    setSession(next);
  };

  const signOut = async () => {
    await storage.remove(KEY);
    setSession(null);
  };

  const updateUser = async (user: User) => {
    const saved = await storage.get(KEY);
    if (!saved) return;
    const next = { ...(JSON.parse(saved) as Session), user };
    await storage.set(KEY, JSON.stringify(next));
    setSession(next);
  };

  useEffect(() => {
    (async () => {
      const saved = await storage.get(KEY);
      if (saved) {
        const stored = JSON.parse(saved) as Session;
        setSession(stored);
        // Check the token in the background and pick up any change to the account.
        // Only a refusal signs the user out: with no network (a rider on the road) the saved session stays.
        api<{ user: User }>('/me', { token: stored.token })
          .then(({ user }) => updateUser(user))
          .catch((error) => {
            if (error instanceof ApiError && error.status === 401) signOut();
          });
      }
      setLoading(false);
    })();
  }, []);

  return <AuthContext value={{ session, loading, signIn, signOut, updateUser }}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
