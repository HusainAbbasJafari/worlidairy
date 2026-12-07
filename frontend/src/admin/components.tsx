import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme';

/** A number with a label on a soft tint, for the admin's at-a-glance counts. */
export function StatTile({ label, value, tint, color = colors.ink }: { label: string; value: string | number; tint: string; color?: string }) {
  return (
    <View style={[styles.tile, { backgroundColor: tint }]}>
      <Text style={[styles.value, { color }]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

/** One bar split into delivered, not delivered and pending. */
export function RouteBar({ delivered, notDelivered, pending }: { delivered: number; notDelivered: number; pending: number }) {
  const total = delivered + notDelivered + pending;
  if (total === 0) return <View style={styles.bar} />;
  return (
    <View style={styles.bar}>
      <View style={{ flex: delivered, backgroundColor: colors.mint }} />
      <View style={{ flex: notDelivered, backgroundColor: colors.coral }} />
      <View style={{ flex: pending, backgroundColor: colors.skyDeep }} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, minWidth: 74, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center', gap: 2 },
  value: { fontSize: 24, fontWeight: '800' },
  label: { fontSize: 12, color: colors.ink, opacity: 0.75, textAlign: 'center' },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.line },
});
