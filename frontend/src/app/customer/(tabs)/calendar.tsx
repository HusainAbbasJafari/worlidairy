import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api';
import { useAuth } from '@/auth';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Loading, ProductImage, Screen } from '@/components/ui';
import type { Product } from '@/customer/api';
import { WEEKDAY_NAMES } from '@/format';
import { colors, pastels, shadow } from '@/theme';

type Status = 'DELIVERED' | 'NOT_DELIVERED' | 'PENDING' | 'SKIPPED' | 'SCHEDULED' | 'NONE';

interface Day {
  date: string;
  status: Status;
  reason: string | null;
  items: { productId: string; quantity: number; product: Product }[];
}

/** How each kind of day looks: in the grid (tint, icon) and in the day's card. */
const look: Record<Status, { label: string; color: string; tint: string; icon: IconName | null }> = {
  DELIVERED: { label: 'Delivered', color: colors.mint, tint: pastels.mint, icon: 'check' },
  NOT_DELIVERED: { label: 'Not delivered', color: colors.coral, tint: pastels.peach, icon: 'close' },
  // Locked and coming: from the cutoff the evening before until the rider marks it.
  PENDING: { label: 'Confirmed', color: colors.sunDeep, tint: pastels.butter, icon: 'truck' },
  SKIPPED: { label: 'Paused', color: '#8d94ad', tint: '#eef0f5', icon: 'pause' },
  SCHEDULED: { label: 'Planned', color: '#4a9be8', tint: colors.white, icon: null },
  NONE: { label: 'No delivery', color: colors.muted, tint: 'transparent', icon: null },
};

const reasons: Record<string, string> = {
  CUSTOMER_UNAVAILABLE: 'You were not available',
  GATE_LOCKED: 'The gate was locked',
  ADDRESS_NOT_FOUND: 'The rider could not find the address',
  MISSED_WINDOW: 'It missed the 7 AM delivery window',
  LOW_BALANCE: 'It was not sent out: the wallet balance was too low',
};

/** One sentence under the day's title, saying what happened or will happen. */
function explain(day: Day): string {
  switch (day.status) {
    case 'DELIVERED':
      return 'Delivered to your door and paid from your wallet.';
    case 'NOT_DELIVERED':
      return `${reasons[day.reason ?? ''] ?? 'Not delivered'}. You were not charged.`;
    case 'PENDING':
      return 'Locked in and on its way. Arrives between 5 and 7 AM.';
    case 'SKIPPED':
      return 'You paused this day. No delivery, no charge.';
    case 'SCHEDULED':
      return 'Planned from your subscriptions. You can change it until 8 PM the evening before.';
    default:
      return 'Nothing is planned for this day.';
  }
}

const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const longDay = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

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
  const thisMonth = data.today.slice(0, 7);
  // Count from the month last asked for, not the one on screen, so quick taps are not lost while loading.
  const step = (by: number) => setMonth((asked) => shiftMonth(asked || current, by));
  // Grid rows start on Monday. getUTCDay(): 0 = Sunday.
  const firstWeekday = (new Date(data.days[0]!.date).getUTCDay() + 6) % 7;
  const cells: (Day | null)[] = [...Array(firstWeekday).fill(null), ...data.days];
  while (cells.length % 7) cells.push(null);
  const detail = data.days.find((d) => d.date === selected) ?? data.days.find((d) => d.date === data.today) ?? data.days[0];
  const count = (...statuses: Status[]) => data.days.filter((d) => statuses.includes(d.status)).length;
  const done = count('DELIVERED');
  const finished = done + count('NOT_DELIVERED');
  const units = detail?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  return (
    <Screen header={<Header title="Delivery calendar" />}>
      <View style={styles.card}>
        <View style={styles.monthBar}>
          <MonthButton icon="back" label="Previous month" onPress={() => step(-1)} />
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={styles.month}>{monthName.format(new Date(`${current}-01`))}</Text>
            <Text style={styles.monthSub}>
              {count('DELIVERED', 'NOT_DELIVERED', 'PENDING', 'SCHEDULED')} delivery days this month
            </Text>
          </View>
          <MonthButton icon="forward" label="Next month" onPress={() => step(1)} />
        </View>

        {finished > 0 && (
          <View style={{ gap: 6 }}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${Math.round((done / finished) * 100)}%` }]} />
            </View>
            <Text style={styles.progressText}>
              {done} of {finished} delivered so far
            </Text>
          </View>
        )}

        <View style={styles.stats}>
          <Stat value={count('DELIVERED')} label="Delivered" color={colors.mint} tint={pastels.mint} />
          <Stat value={count('PENDING', 'SCHEDULED')} label="Coming" color="#4a9be8" tint={pastels.sky} />
          <Stat value={count('SKIPPED')} label="Paused" color="#8d94ad" tint="#eef0f5" />
          <Stat value={count('NOT_DELIVERED')} label="Missed" color={colors.coral} tint={pastels.peach} />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.week}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <Text key={d} style={[styles.weekday, d === 0 && { color: colors.coral }]}>
              {WEEKDAY_NAMES[d]!.slice(0, 1)}
            </Text>
          ))}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <View key={row} style={styles.week}>
            {cells.slice(row * 7, row * 7 + 7).map((day, i) =>
              day ? (
                <DayCell key={day.date} day={day} today={day.date === data.today} selected={day.date === detail?.date} onPress={() => setSelected(day.date)} />
              ) : (
                <View key={`empty-${i}`} style={styles.cellBox} />
              ),
            )}
          </View>
        ))}

        <View style={styles.legend}>
          {(['DELIVERED', 'PENDING', 'SCHEDULED', 'SKIPPED', 'NOT_DELIVERED'] as const).map((status) => (
            <View key={status} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: look[status].color }]} />
              <Text style={styles.legendText}>{look[status].label}</Text>
            </View>
          ))}
        </View>
      </View>

      {current !== thisMonth && (
        <Pressable
          style={styles.todayPill}
          onPress={() => {
            setMonth(thisMonth);
            setSelected('');
          }}
          accessibilityRole="button"
        >
          <Icon name="calendar" size={16} />
          <Text style={styles.todayPillText}>Back to today</Text>
        </Pressable>
      )}

      {detail && (
        <View style={styles.card}>
          <View style={styles.detailHead}>
            <View style={[styles.detailIcon, { backgroundColor: detail.status === 'NONE' || detail.status === 'SCHEDULED' ? pastels.sky : look[detail.status].tint }]}>
              <Icon name={look[detail.status].icon ?? 'calendar'} size={24} color={detail.status === 'NONE' ? colors.muted : look[detail.status].color} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.detailDate}>
                {detail.date === data.today ? 'Today · ' : ''}
                {longDay.format(new Date(detail.date))}
              </Text>
              <Text style={[styles.detailStatus, { color: look[detail.status].color }]}>{look[detail.status].label}</Text>
            </View>
          </View>
          <Text style={styles.detailText}>{explain(detail)}</Text>

          {detail.items.length > 0 && (
            <View style={{ gap: 10 }}>
              {detail.items.map((item) => (
                <View key={item.productId} style={styles.item}>
                  <View style={styles.itemImage}>
                    <ProductImage name={item.product.imageUrl} photo={item.product.photoUrl} size={40} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.product.name}</Text>
                    <Text style={styles.itemUnit}>{item.product.unit}</Text>
                  </View>
                  <Text style={styles.qty}>× {item.quantity}</Text>
                </View>
              ))}
              <Text style={styles.units}>
                {units} {units === 1 ? 'item' : 'items'}
              </Text>
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}

function DayCell({ day, today, selected, onPress }: { day: Day; today: boolean; selected: boolean; onPress: () => void }) {
  const l = look[day.status];
  const quiet = day.status === 'NONE';
  return (
    <View style={styles.cellBox}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${longDay.format(new Date(day.date))}: ${l.label}`}
        style={[
          styles.cell,
          { backgroundColor: l.tint },
          day.status === 'SCHEDULED' && styles.cellPlanned,
          today && styles.cellToday,
          selected && styles.cellSelected,
        ]}
      >
        <Text style={[styles.dayNumber, quiet && { color: colors.muted }, day.status === 'SKIPPED' && styles.skipped, selected && { color: colors.white }]}>
          {Number(day.date.slice(8))}
        </Text>
        {l.icon ? (
          <Icon name={l.icon} size={12} color={selected ? colors.white : l.color} />
        ) : day.status === 'SCHEDULED' ? (
          <View style={[styles.plannedDot, selected && { backgroundColor: colors.white }]} />
        ) : (
          <View style={{ height: 12 }} />
        )}
      </Pressable>
    </View>
  );
}

function Stat({ value, label, color, tint }: { value: number; label: string; color: string; tint: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: tint }]}>
      <Text style={[styles.statNumber, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function MonthButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.monthButton, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 24, padding: 16, gap: 14, ...shadow },
  monthBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  monthButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.page, alignItems: 'center', justifyContent: 'center' },
  month: { fontSize: 20, fontWeight: '800', color: colors.ink },
  monthSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: pastels.peach, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: colors.mint },
  progressText: { fontSize: 12, color: colors.muted },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 16, paddingVertical: 10, alignItems: 'center', gap: 2 },
  statNumber: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 11, color: colors.ink, opacity: 0.7 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '700', paddingBottom: 4 },
  cellBox: { flex: 1, aspectRatio: 0.9, padding: 2 },
  cell: { flex: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2 },
  cellPlanned: { borderWidth: 1, borderColor: colors.line },
  cellToday: { borderWidth: 2, borderColor: colors.navy },
  cellSelected: { backgroundColor: colors.navy, borderColor: colors.navy },
  dayNumber: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  skipped: { textDecorationLine: 'line-through', color: '#8d94ad' },
  plannedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4a9be8', marginVertical: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 6, paddingTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: colors.muted, fontSize: 12 },
  todayPill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.sun, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 16 },
  todayPillText: { fontWeight: '800', color: colors.ink },
  detailHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  detailIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  detailDate: { fontSize: 17, fontWeight: '800', color: colors.ink },
  detailStatus: { fontSize: 13, fontWeight: '700' },
  detailText: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemImage: { width: 52, height: 52, borderRadius: 14, backgroundColor: pastels.sky, alignItems: 'center', justifyContent: 'center' },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  itemUnit: { fontSize: 12, color: colors.muted },
  qty: { fontSize: 15, fontWeight: '800', color: colors.ink, backgroundColor: colors.page, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, overflow: 'hidden' },
  units: { fontSize: 12, color: colors.muted, textAlign: 'right' },
});
