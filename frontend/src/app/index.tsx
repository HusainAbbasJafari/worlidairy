import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

// Temporary role picker. OTP sign-in will replace it and route each user by their role.
const roles = [
  { href: '/customer', label: 'Customer' },
  { href: '/rider', label: 'Rider' },
  { href: '/admin', label: 'Admin' },
] as const;

export default function Home() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Worli Dairy' }} />
      {roles.map((role) => (
        <Link key={role.href} href={role.href} style={styles.link}>
          <Text>{role.label}</Text>
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  link: { padding: 16, borderWidth: 1, borderColor: '#ccc', borderRadius: 8, textAlign: 'center' },
});
