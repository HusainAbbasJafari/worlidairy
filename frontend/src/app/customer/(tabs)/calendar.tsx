import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api';
import { useAuth } from '@/auth';
import { Header } from '@/components/Header';
import { Button, Card, Loading, Muted, ProductImage, Screen, Title } from '@/components/ui';
import type { Product } from '@/customer/api';
import { formatDay, WEEKDAY_NAMES } from '@/format';
import { colors } from '@/theme';

type Status = 'DELIVERED' | 'NOT_DELIVERED' | 'PENDING' | 'SKIPPED' | 'SCHEDULED' | 'NONE';

interface Day {
  date: string;
  status: Status;
  reason: string | null;
  items: { productId: string; quantity: number; product: Product }[];
}

const look: Record<Status, { label: string; color: string }> = {
  DELIVERED: { label: 'Delivered', color: colors.success },
  NOT_DELIVERED: { label: 'Not delivered', color: colors.danger },
  PENDING: { label: 'On the way', color: colors.gold },
  SKIPPED: { label: 'Skipped', color: colors.muted },
  SCHEDULED: { label: 'Planned', color: colors.navy },
  NONE: { label: '', color: 'transparent' },
};

const reasons: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: 'You were not available',
  GATE_LOCKED: 'The gate was locked',
  ADDRESS_NOT_FOUND: 'The rider could not find the address',
  MISSED_WINDOW: 'Missed the 7 AM delivery window',
};

const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function shiftMonth(month: string, by: number) {
  const [year = 0, m = 1] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, m - 1 + by, 1));
  return date.toISOString().slice(0, 7);
}

export default function Calendar() {
  const { session } = useAuth();
  const [month, setMonth] = useState('');
  const [data, setData] = useState<{ month: string; today: string; days: Day[] } | null>(null);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const query = month ? `?month=${month}` : '';
      const result = await api<{ month: string; today: string; days: Day[] }>(`/customer/calendar${query}`, {
        token: session?.token,
      });
      setData(result);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [month, session]);

  // Reload whenever the month changes.
  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <Loading error={error} onRetry={load} />;

  const current = data.month;
  // Count from the month last asked for, not the one on screen, so quick taps are not lost while loading.
  const step = (by: number) => setMonth((asked) => shiftMonth(asked || current, by));
  // Grid rows start on Monday. getUTCDay(): 0 = Sunday.
  const firstWeekday = (new Date(data.days[0]!.date).getUTCDay() + 6) % 7;
  const cells: (Day | null)[] = [...Array(firstWeekday).fill(null), ...data.days];
  while (cells.length % 7) cells.push(null);
  const detail = data.days.find((d) => d.date === (selected || data.today));
  const count = (status: Status) => data.days.filter((d) => d.status === status).length;

  return (
    <Screen header={<Header title="Delivery calendar" />}>
      <View style={styles.monthBar}>
        <Button small variant="secondary" title="‹" onPress={() => step(-1)} />
        <Text style={styles.month}>{monthName.format(new Date(`${current}-01`))}</Text>
        <Button small variant="secondary" title="›" onPress={() => step(1)} />
      </View>

      <Card style={{ gap: 4 }}>
        <View style={styles.week}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <Text key={d} style={styles.weekday}>
              {WEEKDAY_NAMES[d]}
            </Text>
          ))}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <View key={row} style={styles.week}>
            {cells.slice(row * 7, row * 7 + 7).map((day, i) =>
              day ? (
                <Pressable
                  key={day.date}
                  onPress={() => setSelected(day.date)}
                  style={[styles.cell, day.date === detail?.date && styles.cellSelected]}
                >
                  <Text style={[styles.dayNumber, day.date === data.today && styles.today]}>{Number(day.date.slice(8))}</Text>
                  <View style={[styles.dot, { backgroundColor: look[day.status].color }]} />
                </Pressable>
              ) : (
                <View key={`empty-${i}`} style={styles.cell} />
              ),
            )}
          </View>
        ))}
      </Card>

      <View style={styles.legend}>
        {(['DELIVERED', 'NOT_DELIVERED', 'SKIPPED', 'SCHEDULED'] as const).map((status) => (
          <View key={status} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: look[status].color }]} />
            <Text style={styles.legendText}>
              {look[status].label} {status !== 'SCHEDULED' && `(${count(status)})`}
            </Text>
          </View>
        ))}
      </View>

      {detail && (
        <Card>
          <View style={styles.row}>
            <Title>{formatDay(detail.date)}</Title>
            <View style={{ flex: 1 }} />
            {detail.status !== 'NONE' && (
              <Text style={[styles.badge, { backgroundColor: look[detail.status].color }]}>{look[detail.status].label}</Text>
            )}
          </View>
          {detail.status === 'NONE' && <Muted>No delivery on this day.</Muted>}
          {detail.status === 'SKIPPED' && <Muted>You skipped this delivery. You were not charged.</Muted>}
          {detail.status === 'NOT_DELIVERED' && (
            <Muted>
              {reasons[detail.reason ?? ''] ?? 'Not delivered'}. You were not charged.
            </Muted>
          )}
          {detail.items.map((item) => (
            <View key={item.productId} style={styles.row}>
              <ProductImage name={item.product.imageUrl} size={40} />
              <Text style={[styles.text, { flex: 1 }]}>
                {item.product.name} {item.product.unit}
              </Text>
              <Text style={styles.bold}>× {item.quantity}</Text>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontSize: 18, fontWeight: '700', color: colors.navy },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, paddingVertical: 4 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, gap: 4 },
  cellSelected: { backgroundColor: '#eef0f8' },
  dayNumber: { color: colors.text, fontSize: 15 },
  today: { fontWeight: '800', color: colors.navy, textDecorationLine: 'underline' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { color: colors.text, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { color: colors.white, fontSize: 12, fontWeight: '600', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  text: { color: colors.text },
  bold: { fontWeight: '700', color: colors.text },
});
