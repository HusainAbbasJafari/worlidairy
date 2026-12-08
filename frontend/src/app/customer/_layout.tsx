import { Stack } from 'expo-router';
import { colors } from '@/theme';

// Every customer screen draws its own curved header.
export default function CustomerLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="product/[id]" />
      <Stack.Screen name="subscribe" />
      <Stack.Screen name="subscription" />
      <Stack.Screen name="wallet" />
      <Stack.Screen name="address" />
      <Stack.Screen name="edit-profile" />
      <Stack.Screen name="account" />
      <Stack.Screen name="help" />
    </Stack>
  );
}
