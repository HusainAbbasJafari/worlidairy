import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from '@/auth';
import { colors } from '@/theme';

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
    <Stack
      screenOptions={{
        headerTitleAlign: 'center',
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: colors.white,
        contentStyle: { backgroundColor: colors.cream },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* Each role can open only its own screens. The server checks the role again on every request. */}
      <Stack.Protected guard={role === 'CUSTOMER'}>
        <Stack.Screen name="customer/index" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'RIDER'}>
        <Stack.Screen name="rider/index" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'ADMIN'}>
        <Stack.Screen name="admin/index" />
      </Stack.Protected>
    </Stack>
  );
}
