import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

// Google Identity Services: Google draws its own button and hands back a signed ID token,
// which the server checks before trusting anything in it.
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const SCRIPT = 'https://accounts.google.com/gsi/client';

/** True when Google sign-in is set up for this build. */
export const googleAvailable = Boolean(CLIENT_ID);

interface GoogleIdentity {
  accounts: {
    id: {
      initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void;
      renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
}

let loading: Promise<GoogleIdentity> | null = null;
function loadGoogle(): Promise<GoogleIdentity> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve((window as unknown as { google: GoogleIdentity }).google);
    script.onerror = () => {
      loading = null;
      reject(new Error('Could not load Google sign-in.'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/** "Continue with Google". Calls onToken with the ID token to send to the server. */
export function GoogleButton({ onToken, onError }: { onToken: (idToken: string) => void; onError: (message: string) => void }) {
  // On the web a View is a DOM element, which Google draws its button into.
  const box = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  const callback = useRef(onToken);
  callback.current = onToken;

  useEffect(() => {
    if (!CLIENT_ID || width === 0) return;
    loadGoogle()
      .then((google) => {
        google.accounts.id.initialize({ client_id: CLIENT_ID, callback: ({ credential }) => callback.current(credential) });
        if (!box.current) return;
        google.accounts.id.renderButton(box.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'center',
          width: Math.min(400, Math.round(width)),
        });
      })
      .catch((e: Error) => onError(e.message));
  }, [width, onError]);

  if (!CLIENT_ID) return null;
  return <View ref={(node) => void (box.current = node as unknown as HTMLElement | null)} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ minHeight: 44, alignItems: 'center' }} />;
}
