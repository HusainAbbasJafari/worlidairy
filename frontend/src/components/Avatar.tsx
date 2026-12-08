import { Image, StyleSheet, Text, View } from 'react-native';
import { photoUri } from '@/components/ui';
import { colors } from '@/theme';

/** A round profile picture: the uploaded photo, or the first letter of the name on a colour. */
export function Avatar({ name, photo, size = 44, tint = colors.sun }: { name: string; photo?: string | null; size?: number; tint?: string }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (photo) return <Image source={{ uri: photoUri(photo) }} style={[box, styles.photo]} accessibilityLabel={`${name}'s photo`} />;
  return (
    <View style={[box, styles.letterBox, { backgroundColor: tint }]}>
      <Text style={[styles.letter, { fontSize: size * 0.42 }]}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { backgroundColor: colors.line },
  letterBox: { alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '800', color: colors.ink },
});
