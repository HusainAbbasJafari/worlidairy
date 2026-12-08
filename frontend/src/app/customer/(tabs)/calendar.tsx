import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api';
import { useAuth } from '@/auth';
import { Header } from '@/components/Header';
import { Card, IconButton, Loading, Muted, ProductImage, Screen, Title } from '@/components/ui';
import type { Product } from '@/customer/api';
import { formatDay, WEEKDAY_NAMES } from '@/format';
import { colors, pastels } from '@/theme';

type Status = 'DELIVERED' | 'NOT_DELIVERED' | 'PENDING' | 'SKIPPED' | 'SCHEDULED' | 'NONE';

interface Day {
  date: string;
  status: Status;
  reason: string | null;
  items: { productId: string; quantity: number; product: Product }[];
}

const look: Record<Status, { label: string; color: string }> = {
  DELIVERED: { label: 'Delivered', color: colors.mint },
  NOT_DELIVERED: { label: 'Not delivered', color: colors.coral },
  // Locked and coming: from the cutoff the evening before until the rider marks it.
  PENDING: { label: 'Confirmed', color: colors.sunDeep },
  SKIPPED: { label: 'Skipped', color: '#a3aac2' },
  SCHEDULED: { label: 'Planned', color: '#5aa9f0' },
  NONE: { label: '', color: 'transparent' },
};

const reasons: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: 'You were not available',
  GATE_LOCKED: 'The gate was locked',
  ADDRESS_NOT_FOUND: 'The rider could not find the address',
  MISSED_WINDOW: 'Missed the 7 AM delivery window',
  LOW_BALANCE: 'Not sent out: your wallet balance was too low',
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
        <IconButton icon="back" label="Previous month" onPress={() => step(-1)} />
        <Text style={styles.month}>{monthName.format(new Date(`${current}-01`))}</Text>
        <IconButton icon="forward" label="Next month" onPress={() => step(1)} />
      </View>

      <View style={styles.summary}>
        {(
          [
            ['DELIVERED', pastels.mint],
            ['NOT_DELIVERED', pastels.peach],
            ['SKIPPED', pastels.lavender],
          ] as const
        ).map(([status, tint]) => (
          <View key={status} style={[styles.stat, { backgroundColor: tint }]}>
            <Text style={styles.statNumber}>{count(status)}</Text>
            <Text style={styles.statLabel}>{look[status].label}</Text>
          </View>
        ))}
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
                  style={[styles.cell, day.date === data.today && styles.cellToday, day.date === detail?.date && styles.cellSelected]}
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
        {(['DELIVERED', 'NOT_DELIVERED', 'SKIPPED', 'PENDING', 'SCHEDULED'] as const).map((status) => (
          <View key={status} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: look[status].color }]} />
            <Text style={styles.legendText}>{look[status].label}</Text>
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
              <ProductImage name={item.product.imageUrl} photo={item.product.photoUrl} size={40} />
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
  month: { fontSize: 18, fontWeight: '800', color: colors.ink },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, paddingVertical: 4 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 999, gap: 3, margin: 2 },
  cellToday: { borderWidth: 2, borderColor: colors.skyDeep },
  cellSelected: { backgroundColor: colors.sun, borderColor: colors.sun },
  dayNumber: { color: colors.ink, fontSize: 15 },
  today: { fontWeight: '800', color: colors.ink },
  dot: { width: 8, height: 8, borderRadius: 4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10 },
  legendText: { color: colors.ink, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { color: colors.white, fontSize: 12, fontWeight: '700', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
  text: { color: colors.ink },
  bold: { fontWeight: '800', color: colors.ink },
  summary: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: 18, padding: 12, gap: 2 },
  statNumber: { fontSize: 22, fontWeight: '800', color: colors.ink },
  statLabel: { fontSize: 12, color: colors.ink, opacity: 0.75 },
});
