import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';
import { AuthProvider, useAuth } from '@/auth';
import { Button } from '@/components/ui';
import { colors, stackOptions } from '@/theme';

/** Shown instead of a blank or red screen if a screen crashes: the customer can try again. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.error(error);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.page }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: colors.muted }}>This screen could not be shown. Your orders and wallet are safe.</Text>
      <Button title="Try again" onPress={retry} />
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <Screens />
    </AuthProvider>
  );
}

function Screens() {
  const { session, loading } = useAuth();
  const role = session?.user.role;

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.cream }}>
        <ActivityIndicator size="large" color={colors.navy} />
      </View>
    );
  }

  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* Each role can open only its own screens. The server checks the role again on every request. */}
      <Stack.Protected guard={role === 'CUSTOMER'}>
        <Stack.Screen name="customer" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'RIDER'}>
        <Stack.Screen name="rider" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={role === 'ADMIN'}>
        <Stack.Screen name="admin" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
