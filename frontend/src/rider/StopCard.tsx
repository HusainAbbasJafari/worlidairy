import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Button, Card, ProductImage } from '@/components/ui';
import { formatTimeIst } from '@/format';
import type { Reason, Stop } from '@/rider/api';
import { colors, pastels } from '@/theme';

export const reasonLabels: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: 'Customer unavailable',
  GATE_LOCKED: 'Gate locked',
  ADDRESS_NOT_FOUND: 'Address not found',
  MISSED_WINDOW: 'Missed delivery window',
};

/** Google Maps directions; opens the Maps app when it is installed. */
function openMaps(stop: Stop) {
  const { latitude, longitude, address } = stop.customer;
  const destination = latitude != null && longitude != null ? `${latitude},${longitude}` : encodeURIComponent(address);
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${destination}`);
}

export function StopCard({
  stop,
  next,
  lockedOut,
  onMark,
}: {
  stop: Stop;
  next: boolean;
  lockedOut: boolean;
  onMark: (type: 'DELIVERED' | 'NOT_DELIVERED', reason?: Reason) => void;
}) {
  const [choosingReason, setChoosingReason] = useState(false);
  const open = stop.status === 'PENDING';
  const delivered = stop.status === 'DELIVERED';
  // A stop marked Not delivered can still be delivered if the rider goes back before the lockout.
  const canRetry = stop.status === 'NOT_DELIVERED' && stop.reason !== 'MISSED_WINDOW' && !lockedOut;

  const badge = delivered
    ? { color: colors.mint, icon: 'check' as const }
    : stop.status === 'NOT_DELIVERED'
      ? { color: colors.coral, icon: 'error' as const }
      : null;

  return (
    <Card style={[next && styles.next, !open && styles.done]}>
      <View style={styles.row}>
        <View style={[styles.number, { backgroundColor: badge?.color ?? (next ? colors.sun : colors.sky) }]}>
          {badge ? <Icon name={badge.icon} size={20} color={colors.white} /> : <Text style={styles.numberText}>{stop.routeOrder}</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{stop.customer.name}</Text>
          <Text style={styles.address}>{stop.customer.address}</Text>
        </View>
        {next && <Text style={styles.nextTag}>Next</Text>}
      </View>

      {stop.customer.instructions !== '' && open && (
        <View style={styles.instructions}>
          <Icon name="info" size={16} color="#b07d00" />
          <Text style={styles.instructionsText}>{stop.customer.instructions}</Text>
        </View>
      )}

      <View style={styles.items}>
        {stop.items.map((item) => (
          <View key={item.productId} style={styles.item}>
            <ProductImage name={item.imageUrl} photo={item.photoUrl} size={32} />
            <Text style={styles.itemText}>
              <Text style={styles.qty}>{item.quantity} ×</Text> {item.name} {item.unit}
            </Text>
          </View>
        ))}
      </View>

      {!open && (
        <View style={styles.row}>
          <Text style={[styles.result, { color: badge?.color }]}>
            {delivered ? 'Delivered' : `Not delivered: ${reasonLabels[stop.reason ?? ''] ?? 'no reason'}`}
            {stop.markedAt && !stop.waiting ? ` at ${formatTimeIst(stop.markedAt)}` : ''}
          </Text>
          {stop.waiting && (
            <View style={styles.waiting}>
              <Icon name="sync" size={14} />
              <Text style={styles.waitingText}>Waiting to sync</Text>
            </View>
          )}
        </View>
      )}

      {open && !lockedOut && !choosingReason && (
        <>
          <View style={styles.row}>
            <Pressable accessibilityLabel="Navigate" style={styles.round} onPress={() => openMaps(stop)}>
              <Icon name="map" size={22} />
            </Pressable>
            <Pressable accessibilityLabel="Call customer" style={styles.round} onPress={() => Linking.openURL(`tel:${stop.customer.phone}`)}>
              <Icon name="call" size={22} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Button title="Not delivered" variant="secondary" onPress={() => setChoosingReason(true)} />
            </View>
          </View>
          <Button title="Delivered" icon="check" onPress={() => onMark('DELIVERED')} />
        </>
      )}

      {open && !lockedOut && choosingReason && (
        <View style={styles.reasons}>
          <Text style={styles.reasonTitle}>Why was it not delivered?</Text>
          {(['CUSTOMER_UNAVAILABLE', 'GATE_LOCKED', 'ADDRESS_NOT_FOUND'] as const).map((reason) => (
            <Button key={reason} title={reasonLabels[reason]!} variant="danger" onPress={() => (setChoosingReason(false), onMark('NOT_DELIVERED', reason))} />
          ))}
          <Button title="Cancel" variant="secondary" onPress={() => setChoosingReason(false)} />
        </View>
      )}

      {canRetry && <Button small variant="secondary" title="Delivered after all" onPress={() => onMark('DELIVERED')} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  next: { borderWidth: 3, borderColor: colors.sun },
  done: { opacity: 0.85 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  number: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 17, fontWeight: '800', color: colors.ink },
  name: { fontSize: 17, fontWeight: '800', color: colors.ink },
  address: { color: colors.muted, lineHeight: 20 },
  nextTag: { backgroundColor: colors.sun, color: colors.ink, fontWeight: '800', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, overflow: 'hidden' },
  instructions: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: pastels.butter, borderRadius: 12, padding: 10 },
  instructionsText: { flex: 1, color: colors.ink, fontWeight: '700' },
  items: { gap: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemText: { flex: 1, color: colors.ink, fontSize: 15 },
  qty: { fontWeight: '800', fontSize: 17 },
  result: { flex: 1, fontWeight: '700' },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: pastels.butter, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  waitingText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  round: { width: 52, height: 52, borderRadius: 26, backgroundColor: pastels.sky, alignItems: 'center', justifyContent: 'center' },
  reasons: { gap: 8 },
  reasonTitle: { fontWeight: '800', color: colors.ink },
});
