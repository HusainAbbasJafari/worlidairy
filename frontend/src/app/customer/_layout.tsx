import { Stack } from 'expo-router';
import { stackOptions } from '@/theme';

export default function CustomerLayout() {
  return (
    <Stack screenOptions={stackOptions}>
      <Stack.Screen name="index" options={{ title: 'Worli Dairy' }} />
      <Stack.Screen name="products" options={{ title: 'Products' }} />
      <Stack.Screen name="subscribe" options={{ title: 'New subscription' }} />
      <Stack.Screen name="subscription" options={{ title: 'Manage subscription' }} />
      <Stack.Screen name="calendar" options={{ title: 'Delivery calendar' }} />
      <Stack.Screen name="profile" options={{ title: 'Delivery details' }} />
    </Stack>
  );
}
