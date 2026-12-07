import type { ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { productImages } from '@/images';
import { colors } from '@/theme';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Loading({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      {error ? (
        <>
          <Text style={styles.errorText}>{error}</Text>
          {onRetry && <Button title="Try again" onPress={onRetry} variant="secondary" />}
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.navy} />
      )}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

type Variant = 'primary' | 'secondary' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, styles[variant], small && styles.small, disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, variant !== 'primary' && styles[`${variant}Text`]]}>{title}</Text>
    </Pressable>
  );
}

const tones = {
  info: { backgroundColor: '#e8ecf9', borderColor: '#b9c3ea' },
  warning: { backgroundColor: '#fff3dc', borderColor: colors.gold },
  success: { backgroundColor: '#e3f4ea', borderColor: '#9ed3b3' },
  error: { backgroundColor: '#fbe6e2', borderColor: '#eba99d' },
};

export type Tone = keyof typeof tones;

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <View style={[styles.notice, tones[tone]]}>
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

export function Stepper({ value, onChange, min = 1, max = 20 }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <View style={styles.stepper}>
      <Pressable style={styles.stepButton} onPress={() => onChange(Math.max(min, value - 1))} disabled={value <= min}>
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable style={styles.stepButton} onPress={() => onChange(Math.min(max, value + 1))} disabled={value >= max}>
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

export function ProductImage({ name, size = 56 }: { name: string | null; size?: number }) {
  const source = productImages[(name ?? 'milk') as keyof typeof productImages] ?? productImages.milk;
  return <Image source={source} style={{ width: size, height: size, borderRadius: 10, backgroundColor: colors.white }} resizeMode="cover" />;
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center', paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 18, fontWeight: '700', color: colors.navy },
  muted: { color: colors.muted },
  errorText: { color: colors.danger, textAlign: 'center' },
  button: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', borderWidth: 1.5, borderColor: colors.navy },
  small: { paddingVertical: 8, paddingHorizontal: 14 },
  primary: { backgroundColor: colors.navy },
  secondary: { backgroundColor: colors.white },
  danger: { backgroundColor: colors.white, borderColor: colors.danger },
  disabled: { opacity: 0.5 },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 15 },
  secondaryText: { color: colors.navy },
  dangerText: { color: colors.danger },
  notice: { borderWidth: 1, borderRadius: 12, padding: 12 },
  noticeText: { color: colors.text, lineHeight: 20 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  stepButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, color: colors.navy, lineHeight: 24 },
  stepValue: { minWidth: 44, textAlign: 'center', fontSize: 20, fontWeight: '700', color: colors.text },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  chipSelected: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.text },
  chipTextSelected: { color: colors.white, fontWeight: '600' },
});
