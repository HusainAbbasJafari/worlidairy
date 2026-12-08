import type { ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { API_URL } from '@/api';
import { Icon, type IconName } from '@/components/Icon';
import { productImages } from '@/images';
import { colors, pastels, shadow } from '@/theme';

/** A scrolling page. `header` spans the full width above the padded content. */
export function Screen({ children, header }: { children: ReactNode; header?: ReactNode }) {
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      {header}
      <View style={styles.screen}>{children}</View>
    </ScrollView>
  );
}

export function Loading({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <View style={styles.center}>
      {error ? (
        <>
          <Icon name="error" size={36} color={colors.coral} />
          <Text style={styles.errorText}>{error}</Text>
          {onRetry && <Button title="Try again" onPress={onRetry} variant="secondary" />}
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.sunDeep} />
      )}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

/** A section title with an optional link on the right, like "See all". */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

type Variant = 'primary' | 'secondary' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  small,
  icon,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  small?: boolean;
  icon?: IconName;
}) {
  const textColor = variant === 'danger' ? colors.danger : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, styles[variant], small && styles.small, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {icon && <Icon name={icon} size={small ? 16 : 20} color={textColor} />}
      <Text style={[styles.buttonText, small && styles.smallText, { color: textColor }]}>{title}</Text>
    </Pressable>
  );
}

/** A round icon button, like the back and cart buttons in the header. */
export function IconButton({
  icon,
  onPress,
  label,
  tint = colors.white,
  color = colors.ink,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  tint?: string;
  color?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={({ pressed }) => [styles.iconButton, { backgroundColor: tint }, pressed && styles.pressed]}>
      <Icon name={icon} size={22} color={color} />
    </Pressable>
  );
}

const tones = {
  info: { backgroundColor: pastels.sky, icon: 'info', color: '#2b7bd6' },
  warning: { backgroundColor: pastels.butter, icon: 'lock', color: '#b07d00' },
  success: { backgroundColor: pastels.mint, icon: 'check', color: colors.mint },
  error: { backgroundColor: pastels.rose, icon: 'error', color: colors.danger },
} as const;

export type Tone = keyof typeof tones;

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  const look = tones[tone];
  return (
    <View style={[styles.notice, { backgroundColor: look.backgroundColor }]}>
      <Icon name={look.icon} size={20} color={look.color} />
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

/** A pill-shaped − n + control. */
export function Stepper({ value, onChange, min = 1, max = 20, disabled }: { value: number; onChange: (v: number) => void; min?: number; max?: number; disabled?: boolean }) {
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityLabel="Less"
        style={styles.stepButton}
        onPress={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
      >
        <Icon name="minus" size={18} color={value <= min ? colors.muted : colors.ink} />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable
        accessibilityLabel="More"
        style={[styles.stepButton, styles.stepPlus]}
        onPress={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
      >
        <Icon name="plus" size={18} />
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

/**
 * A product's picture: its uploaded `photo` if it has one, else the built-in picture of its family (`name`).
 * `round` fills a circle with the picture instead of fitting it in a rounded square.
 */
export function ProductImage({ name, photo, size = 56, round }: { name: string | null; photo?: string | null; size?: number; round?: boolean }) {
  const source = photo
    ? { uri: photoUri(photo) }
    : (productImages[(name ?? 'milk') as keyof typeof productImages] ?? productImages.milk);
  return (
    <Image
      source={source}
      style={{ width: size, height: size, borderRadius: round ? size / 2 : size / 4, backgroundColor: colors.white }}
      resizeMode={round || photo ? 'cover' : 'contain'}
    />
  );
}

/** Uploaded photos are stored as "/images/<id>" on the API server. */
export const photoUri = (path: string) => (/^(https?:|data:|file:|blob:)/.test(path) ? path : `${API_URL}${path}`);

/** "₹60" in large type, with paise (if any) and a unit in small type: ₹60.50 /day */
export function Price({ paise, suffix, size = 22 }: { paise: number; suffix?: string; size?: number }) {
  const rupees = Math.floor(paise / 100).toLocaleString('en-IN');
  const rest = paise % 100;
  return (
    <Text style={[styles.price, { fontSize: size }]}>
      <Text style={[styles.priceSmall, { fontSize: size * 0.6 }]}>₹</Text>
      {rupees}
      {rest > 0 && <Text style={[styles.priceSmall, { fontSize: size * 0.6 }]}>.{String(rest).padStart(2, '0')}</Text>}
      {suffix && <Text style={styles.priceSuffix}> {suffix}</Text>}
    </Text>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  scroll: { paddingBottom: 32 },
  screen: { padding: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.page },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 16, gap: 10, ...shadow },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  muted: { color: colors.muted, lineHeight: 20 },
  errorText: { color: colors.ink, textAlign: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: colors.ink },
  sectionAction: { color: colors.coral, fontWeight: '700' },
  button: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: 999,
    minHeight: 52,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { minHeight: 38, paddingHorizontal: 16 },
  primary: { backgroundColor: colors.sun },
  secondary: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.line },
  danger: { backgroundColor: pastels.rose },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
  buttonText: { fontWeight: '700', fontSize: 16 },
  smallText: { fontSize: 14 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...shadow },
  notice: { flexDirection: 'row', gap: 10, borderRadius: 16, padding: 14, alignItems: 'flex-start' },
  noticeText: { flex: 1, color: colors.ink, lineHeight: 20 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.white,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 4,
  },
  stepButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  stepPlus: { backgroundColor: colors.sun },
  stepValue: { minWidth: 40, textAlign: 'center', fontSize: 18, fontWeight: '800', color: colors.ink },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white },
  chipSelected: { backgroundColor: colors.sun, borderColor: colors.sun },
  chipText: { color: colors.ink },
  chipTextSelected: { fontWeight: '700' },
  price: { fontWeight: '800', color: colors.ink },
  priceSmall: { fontWeight: '700' },
  priceSuffix: { fontSize: 13, fontWeight: '500', color: colors.muted },
});
