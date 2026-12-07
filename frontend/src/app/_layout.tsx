import { Stack } from 'expo-router';
import { colors } from '@/theme';

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerTitleAlign: 'center',
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: colors.white,
        contentStyle: { backgroundColor: colors.cream },
      }}
    />
  );
}
