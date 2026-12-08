import { StyleSheet, Text, View } from 'react-native';
import { useAdmin, type Demand, type DemandLine } from '@/admin/api';
import { StatTile } from '@/admin/components';
import { exportCsv, toCsv } from '@/admin/csv';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Button, Card, Loading, Muted, ProductImage, Screen, SectionHeader } from '@/components/ui';
import { formatClock, formatDay, formatRupees } from '@/format';
import { colors, pastels } from '@/theme';

function Lines({ lines }: { lines: DemandLine[] }) {
  return (
    <Card style={{ gap: 0, paddingVertical: 4 }}>
      {lines.map((line, i) => (
        <View key={line.productId} style={[styles.row, i > 0 && styles.rowLine]}>
          <ProductImage name={line.imageUrl} photo={line.photoUrl} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{line.name}</Text>
            <Text style={styles.small}>
              {line.unit} · {line.customers} {line.customers === 1 ? 'customer' : 'customers'}
            </Text>
          </View>
          <Text style={styles.quantity}>{line.quantity}</Text>
        </View>
      ))}
    </Card>
  );
}

export default function AdminDemand() {
  // Until the cutoff, customers are still changing tomorrow's orders, so keep it fresh.
  const { data: demand, error, reload } = useAdmin<Demand>('/admin/demand', 15_000);
  if (!demand) return <Loading error={error} onRetry={reload} />;

  const units = demand.lines.reduce((sum, l) => sum + l.quantity, 0);
  const download = () =>
    exportCsv(
      `worli-dairy-demand-${demand.date}.csv`,
      toCsv([
        ['Date', 'Product', 'Pack', 'Quantity', 'Customers', 'Status'],
        ...demand.lines.map((l) => [demand.date, l.name, l.unit, l.quantity, l.customers, demand.locked ? 'Locked' : 'Provisional']),
      ]),
    );

  return (
    <Screen
      header={
        <Header title="Tomorrow’s demand">
          <View style={[styles.status, { backgroundColor: demand.locked ? pastels.mint : pastels.butter }]}>
            <Icon name={demand.locked ? 'lock' : 'clock'} size={20} color={demand.locked ? colors.mint : '#b07d00'} />
            <Text style={styles.statusText}>
              {formatDay(demand.date)}:{' '}
              {demand.locked
                ? `locked at ${formatClock(demand.cutoffTime)}. This is the final packing sheet.`
                : `provisional. Customers can change it until ${formatClock(demand.cutoffTime)} tonight.`}
            </Text>
          </View>
        </Header>
      }
    >
      <View style={styles.tiles}>
        <StatTile label="Units to pack" value={units} tint={pastels.sky} />
        <StatTile label="Stops" value={demand.stops} tint={pastels.lavender} />
        <StatTile label="Order value" value={formatRupees(demand.totalPaise)} tint={pastels.mint} />
      </View>

      <SectionHeader title="Procure and pack" />
      {demand.lines.length === 0 ? (
        <Card>
          <Muted>No orders for {formatDay(demand.date)} yet.</Muted>
        </Card>
      ) : (
        <Lines lines={demand.lines} />
      )}
      <Button title="Export CSV" icon="download" variant="secondary" onPress={download} disabled={demand.lines.length === 0} />

      {demand.heldBackStops > 0 && (
        <>
          <SectionHeader title={`Held back: ${demand.heldBackStops} ${demand.heldBackStops === 1 ? 'order' : 'orders'}`} />
          <Muted>
            {demand.locked
              ? 'These customers’ wallets could not pay when orders locked, so their orders were not sent out. Not included above.'
              : 'These wallets cannot pay for tomorrow yet. Unless the customer recharges before the cutoff, the order will not be sent out. Not included above.'}
          </Muted>
          <Lines lines={demand.heldBack} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 18, padding: 14 },
  statusText: { flex: 1, color: colors.ink, lineHeight: 20 },
  tiles: { flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontWeight: '700', color: colors.ink },
  small: { color: colors.muted, fontSize: 13 },
  quantity: { fontSize: 24, fontWeight: '800', color: colors.ink, minWidth: 40, textAlign: 'right' },
});
