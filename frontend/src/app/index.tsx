import { Link, Stack } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text } from 'react-native';
import { images } from '@/images';
import { colors } from '@/theme';

// Temporary role picker. OTP sign-in will replace it and route each user by their role.
const roles = [
  { href: '/customer', label: 'Customer' },
  { href: '/rider', label: 'Rider' },
  { href: '/admin', label: 'Admin' },
] as const;

export default function Home() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <Image source={images.logo} style={styles.logo} resizeMode="contain" />
      <Text style={styles.tagline}>Pure A2 Milk, How Nature Intended</Text>
      <Image source={images.bannerFarmMorning} style={styles.banner} resizeMode="cover" />
      {roles.map((role) => (
        <Link key={role.href} href={role.href} style={styles.button}>
          Continue as {role.label}
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  logo: { width: 180, height: 126, alignSelf: 'center' },
  tagline: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  banner: { width: '100%', height: 320, borderRadius: 16 },
  button: {
    backgroundColor: colors.navy,
    color: colors.white,
    padding: 16,
    borderRadius: 12,
    overflow: 'hidden',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
});
