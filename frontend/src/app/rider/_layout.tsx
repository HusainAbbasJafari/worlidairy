import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function RiderLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page } }} />;
}
