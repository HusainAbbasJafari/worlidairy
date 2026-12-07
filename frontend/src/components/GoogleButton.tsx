import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useState } from 'react';
import { View } from 'react-native';

// On phones, Google sign-in uses Google's native library. Expo Go does not include it, so the button
// only shows in our own build (a development build or the APK). The web version is GoogleButton.web.tsx.
// Asking for the web client ID makes Google issue an ID token the server already accepts.
const CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/** True when Google sign-in is set up for this build. */
export const googleAvailable = Boolean(CLIENT_ID) && !inExpoGo;

type Library = typeof import('@react-native-google-signin/google-signin');
let library: Library | null = null;
/** Loaded on first use: loading it inside Expo Go would crash, because the native part is missing. */
function google(): Library {
  if (!library) {
    library = require('@react-native-google-signin/google-signin') as Library;
    library.GoogleSignin.configure({ webClientId: CLIENT_ID });
  }
  return library;
}

/** "Continue with Google". Calls onToken with the ID token to send to the server. */
export function GoogleButton({ onToken, onError }: { onToken: (idToken: string) => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  if (!googleAvailable) return null;
  const { GoogleSignin, GoogleSigninButton, isSuccessResponse, isErrorWithCode, statusCodes } = google();

  const signIn = async () => {
    setBusy(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) return; // closed the account picker
      // Forget the choice on the phone, so the next sign-in asks which account to use.
      await GoogleSignin.signOut().catch(() => {});
      if (response.data.idToken) onToken(response.data.idToken);
      else onError('Google did not confirm your account. Please try again.');
    } catch (e) {
      if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) onError('Google Play services are needed to sign in with Google.');
      else if (!(isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS))) {
        onError('Google sign-in did not work. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ alignItems: 'center' }}>
      <GoogleSigninButton size={GoogleSigninButton.Size.Wide} color={GoogleSigninButton.Color.Light} onPress={signIn} disabled={busy} />
    </View>
  );
}
