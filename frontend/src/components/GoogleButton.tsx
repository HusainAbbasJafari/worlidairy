// On phones, Google sign-in needs Google's native library, which needs a development or EAS build
// (it cannot run in Expo Go) and the build's signing fingerprint registered with Google.
// Until that is set up the button is not shown on phones. The web version is GoogleButton.web.tsx.

/** True when Google sign-in is set up for this build. */
export const googleAvailable = false;

export function GoogleButton(_props: { onToken: (idToken: string) => void; onError: (message: string) => void }) {
  return null;
}
