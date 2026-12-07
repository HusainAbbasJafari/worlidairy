import { Stack } from 'expo-router';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { colors } from '@/theme';

export function Placeholder({ title, image }: { title: string; image?: ImageSourcePropType }) {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title }} />
      {image && <Image source={image} style={styles.image} resizeMode="contain" />}
      <Text style={styles.text}>{title} screens go here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  image: { width: '100%', maxWidth: 480, height: 260 },
  text: { color: colors.text },
});
