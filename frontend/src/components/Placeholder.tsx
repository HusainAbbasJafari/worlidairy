import { Stack } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { useAuth } from '@/auth';
import { colors } from '@/theme';

export function Placeholder({ title, image }: { title: string; image?: ImageSourcePropType }) {
  const { session, signOut } = useAuth();

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title }} />
      {image && <Image source={image} style={styles.image} resizeMode="contain" />}
      <Text style={styles.name}>Hello, {session?.user.name}</Text>
      <Text style={styles.text}>{title} screens go here.</Text>
      <Pressable style={styles.button} onPress={signOut}>
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  image: { width: '100%', maxWidth: 480, height: 260 },
  name: { color: colors.navy, fontSize: 20, fontWeight: '700' },
  text: { color: colors.text },
  button: { borderWidth: 1, borderColor: colors.navy, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24 },
  buttonText: { color: colors.navy, fontWeight: '600' },
});
