import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { RouteBar, StatTile } from '@/admin/components';
import { reasonLabels, useAdmin, type RefusedAction, type Today } from '@/admin/api';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Card, IconButton, Loading, Muted, Notice, Screen, SectionHeader } from '@/components/ui';
import { formatClock, formatDateTimeIst, formatDay, formatRupees, formatTimeIst } from '@/format';
import { colors, pastels } from '@/theme';

/** "in 3h 20m" until the lockout, by the server's clock at the last refresh. */
function untilLockout(today: Today) {
  const minutes = Math.round((Date.parse(today.lockoutAt) - Date.parse(today.serverTime)) / 60_000);
  if (minutes <= 0) return null;
  return minutes >= 60 ? `in ${Math.floor(minutes / 60)}h ${minutes % 60}m` : `in ${minutes}m`;
}

export default function AdminToday() {
  const { data: today, error, reload } = useAdmin<Today>('/admin/today', 10_000);
  const { data: refused } = useAdmin<{ actions: RefusedAction[] }>('/admin/rider-actions', 30_000);
  if (!today) return <Loading error={error} onRetry={reload} />;

  const { total } = today;
  const sent = total.delivered + total.pending + total.notDelivered;
  const rate = total.deliveredRate === null ? '–' : `${Math.round(total.deliveredRate * 100)}%`;
  const countdown = untilLockout(today);

  return (
    <Screen
      header={
        <Header title={`Today, ${formatDay(today.date)}`} right={<IconButton icon="settings" label="Settings" onPress={() => router.push('/admin/settings')} />}>
          {/* The one number that matters most this morning: did the milk reach people before the lockout? */}
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>Delivered {today.lockedOut ? 'before' : 'so far, before'} the {formatClock(today.lockoutTime)} lockout</Text>
            <Text style={styles.heroValue}>
              {total.delivered}
              <Text style={styles.heroOf}> of {sent}</Text>
            </Text>
            <RouteBar delivered={total.delivered} notDelivered={total.notDelivered} pending={total.pending} />
            <Text style={styles.heroNote}>
              {rate} delivered · {today.lockedOut ? 'Riders are locked out for today' : countdown ? `Lockout ${countdown}` : 'Lockout now'}
            </Text>
          </View>
        </Header>
      }
    >
        <View style={styles.tiles}>
          <StatTile label="Delivered" value={total.delivered} tint={pastels.mint} color={colors.mint} />
          <StatTile label="Pending" value={total.pending} tint={pastels.sky} />
          <StatTile label="Not delivered" value={total.notDelivered} tint={pastels.rose} color={colors.danger} />
          <StatTile label="Held back" value={total.heldBack} tint={pastels.butter} />
        </View>
        <Muted>
          {formatRupees(total.revenuePaise)} collected from today’s deliveries. Held back: orders not sent out because the wallet could not pay for them.
        </Muted>

        <SectionHeader title="Routes" />
        {today.routes.map((route) => (
          <Card key={route.riderId ?? 'none'}>
            <View style={styles.routeTop}>
              <View style={[styles.avatar, !route.riderId && { backgroundColor: pastels.rose }]}>
                <Icon name="rider" size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.routeName}>{route.name}</Text>
                <Text style={styles.small}>
                  {route.riderId
                    ? route.lastMarkedAt
                      ? `Last stop marked ${formatTimeIst(route.lastMarkedAt)}`
                      : 'No stop marked yet'
                    : 'These customers have no rider. Assign them in Riders.'}
                </Text>
              </View>
              <Text style={styles.routeCount}>
                {route.delivered}/{route.delivered + route.pending + route.notDelivered}
              </Text>
            </View>
            <RouteBar delivered={route.delivered} notDelivered={route.notDelivered} pending={route.pending} />
            <View style={styles.legend}>
              <Text style={styles.small}>
                <Text style={{ color: colors.mint, fontWeight: '700' }}>{route.delivered} delivered</Text> · {route.pending} pending ·{' '}
                <Text style={{ color: colors.danger, fontWeight: '700' }}>{route.notDelivered} not delivered</Text>
                {route.heldBack > 0 && ` · ${route.heldBack} held back`}
              </Text>
              {Object.entries(route.reasons).map(([reason, n]) => (
                <Text key={reason} style={styles.small}>
                  {reasonLabels[reason] ?? reason}: {n}
                </Text>
              ))}
            </View>
          </Card>
        ))}

        {refused && refused.actions.length > 0 && (
          <>
            <SectionHeader title="Refused rider actions" />
            <Notice tone="warning">The server refused these taps, usually because they reached it after the lockout. Check them with the rider.</Notice>
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              {refused.actions.map((a, i) => (
                <View key={a.id} style={[styles.refused, i > 0 && styles.line]}>
                  <Text style={styles.routeName}>
                    {a.rider} → {a.customer}
                  </Text>
                  <Text style={styles.small}>{a.message}</Text>
                  <Text style={styles.small}>
                    Phone clock {formatDateTimeIst(a.deviceTime)} · reached server {formatDateTimeIst(a.receivedAt)}
                    {a.stopStatus && ` · stop now ${a.stopReason ? reasonLabels[a.stopReason] ?? a.stopReason : a.stopStatus.toLowerCase()}`}
                  </Text>
                </View>
              ))}
            </Card>
          </>
        )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.white, borderRadius: 22, padding: 16, gap: 8 },
  heroLabel: { color: colors.muted, fontWeight: '600' },
  heroValue: { fontSize: 44, fontWeight: '800', color: colors.ink },
  heroOf: { fontSize: 22, color: colors.muted },
  heroNote: { color: colors.ink, opacity: 0.8 },
  tiles: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  routeTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: pastels.sky, alignItems: 'center', justifyContent: 'center' },
  routeName: { fontWeight: '800', color: colors.ink },
  routeCount: { fontSize: 20, fontWeight: '800', color: colors.ink },
  small: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  legend: { gap: 2 },
  refused: { paddingVertical: 10, gap: 2 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
});
