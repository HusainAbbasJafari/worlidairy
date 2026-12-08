import { Stack } from 'expo-router';
import { colors } from '@/theme';

// Every admin screen draws its own curved header, like the customer app.
export default function AdminLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="customer/[id]" />
      <Stack.Screen name="product" />
      <Stack.Screen name="offers" />
      <Stack.Screen name="offer" />
    </Stack>
  );
}
