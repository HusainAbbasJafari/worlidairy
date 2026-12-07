import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/components/ui';
import { colors } from '@/theme';

/**
 * The light blue header with a curved bottom edge.
 * `back` shows a back button that falls back to `back` itself when there is no history (a page opened directly on the web).
 * `overlap` leaves room at the bottom for content that sits half over the curve.
 */
export function Header({
  title,
  back,
  right,
  children,
  overlap = 0,
}: {
  title?: string;
  back?: Href;
  right?: ReactNode;
  children?: ReactNode;
  overlap?: number;
}) {
  const insets = useSafeAreaInsets();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace(back!));

  return (
    <View style={[styles.header, { paddingTop: insets.top + 12, paddingBottom: 24 + overlap }]}>
      {/* Soft bubbles for a little depth, like milk splashes. */}
      <View style={[styles.bubble, styles.bubbleLarge]} />
      <View style={[styles.bubble, styles.bubbleSmall]} />
      <View style={styles.inner}>
        {(title || back || right) && (
          <View style={styles.bar}>
            {back ? <IconButton icon="back" label="Back" onPress={goBack} /> : <View style={styles.side} />}
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {right ?? <View style={styles.side} />}
          </View>
        )}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.sky,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: 'hidden',
    paddingHorizontal: 16,
  },
  inner: { width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  side: { width: 44 },
  title: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '800', color: colors.ink },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: colors.skyDeep, opacity: 0.55 },
  bubbleLarge: { width: 220, height: 220, top: -90, right: -60 },
  bubbleSmall: { width: 120, height: 120, bottom: -50, left: -30 },
});
