import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth';
import { AccountCard } from '@/components/AccountCard';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Card, Loading, Notice, ProductImage, Screen, SectionHeader } from '@/components/ui';
import { formatDay } from '@/format';
import { images } from '@/images';
import { useRider } from '@/rider/api';
import { StopCard } from '@/rider/StopCard';
import { colors, pastels } from '@/theme';

export default function RiderRoute() {
  const { session, signOut } = useAuth();
  const rider = useRider();
  const [now, setNow] = useState(Date.now());

  // Ticks the lockout countdown.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const { route, stops } = rider;
  if (!route) return <Loading error={rider.error || (!rider.online ? 'No connection, and no saved route on this phone yet.' : '')} onRetry={rider.refresh} />;

  // The countdown follows the server's clock; the server enforces the lockout either way.
  const minutesLeft = Math.floor((Date.parse(route.lockoutAt) - (now + rider.offsetMs)) / 60_000);
  const lockedOut = route.lockedOut || minutesLeft < 0;
  const done = stops.filter((s) => s.status !== 'PENDING').length;
  const next = stops.find((s) => s.status === 'PENDING');
  const totalUnits = route.load.reduce((sum, l) => sum + l.quantity, 0);

  const sync: { icon: IconName; text: string; tint: string } = !rider.online
    ? { icon: 'offline', text: rider.waiting ? `Offline · ${rider.waiting} waiting` : 'Offline', tint: pastels.peach }
    : rider.syncing
      ? { icon: 'sync', text: 'Syncing…', tint: pastels.sky }
      : rider.waiting
        ? { icon: 'sync', text: `${rider.waiting} waiting`, tint: pastels.butter }
        : { icon: 'synced', text: 'All synced', tint: pastels.mint };

  return (
    <Screen
      header={
        <Header>
          <View style={styles.topRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.hello}>Hello, {session?.user.name.split(' ')[0]}</Text>
              <Text style={styles.date}>Route for {formatDay(route.date)}</Text>
            </View>
            <Pressable onPress={rider.refresh} style={[styles.pill, { backgroundColor: sync.tint }]} accessibilityLabel="Sync now">
              <Icon name={sync.icon} size={16} />
              <Text style={styles.pillText}>{sync.text}</Text>
            </Pressable>
          </View>

          <View style={[styles.lockout, { backgroundColor: lockedOut ? pastels.rose : colors.white }]}>
            <Icon name={lockedOut ? 'lock' : 'clock'} size={18} color={lockedOut ? colors.danger : colors.ink} />
            <Text style={styles.lockoutText}>
              {lockedOut
                ? `Locked at ${route.lockoutTime}. Open stops are now missed.`
                : `Mark stops by ${route.lockoutTime} · ${Math.floor(minutesLeft / 60)} h ${minutesLeft % 60} min left`}
            </Text>
          </View>

          <View style={styles.progressRow}>
            <Text style={styles.progressText}>
              {done} of {stops.length} done
            </Text>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${stops.length ? (done / stops.length) * 100 : 0}%` }]} />
            </View>
          </View>
        </Header>
      }
    >
      {rider.problems.length > 0 && (
        <Pressable onPress={rider.dismissProblems}>
          <Notice tone="error">
            {rider.problems.join('\n')}
            {'\n'}Tap to dismiss.
          </Notice>
        </Pressable>
      )}
      {rider.error !== '' && <Notice tone="error">{rider.error}</Notice>}

      <Card>
        <View style={styles.loadHead}>
          <Icon name="bag" size={20} />
          <Text style={styles.cardTitle}>Load from the hub</Text>
          <Text style={styles.units}>{totalUnits} units</Text>
        </View>
        {route.load.map((line) => (
          <View key={line.productId} style={styles.loadRow}>
            <ProductImage name={line.imageUrl} photo={line.photoUrl} size={36} />
            <Text style={styles.loadName}>
              {line.name} {line.unit}
            </Text>
            <Text style={styles.loadQty}>× {line.quantity}</Text>
          </View>
        ))}
        {route.load.length === 0 && <Text style={styles.empty}>Nothing to deliver today.</Text>}
      </Card>

      {stops.length > 0 && !next && (
        <Card style={styles.complete}>
          <Image source={images.routeDone} style={styles.doneImage} resizeMode="contain" />
          <Text style={styles.cardTitle}>Route complete!</Text>
        </Card>
      )}

      <SectionHeader title={`Stops (${stops.length})`} />
      {stops.map((stop) => (
        <StopCard
          key={stop.id}
          stop={stop}
          next={stop.id === next?.id}
          lockedOut={lockedOut}
          onMark={(type, reason) => rider.mark(stop, type, reason)}
        />
      ))}

      <AccountCard />

      <Button title="Sign out" icon="logout" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { fontSize: 26, fontWeight: '800', color: colors.ink },
  date: { color: colors.ink, opacity: 0.7 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 },
  pillText: { fontWeight: '700', color: colors.ink, fontSize: 13 },
  lockout: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, padding: 12 },
  lockoutText: { flex: 1, color: colors.ink, fontWeight: '700' },
  progressRow: { gap: 6 },
  progressText: { color: colors.ink, fontWeight: '700' },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.white, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.mint, borderRadius: 5 },
  loadHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.ink },
  units: { fontWeight: '800', color: colors.coral },
  loadRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  loadName: { flex: 1, color: colors.ink },
  loadQty: { fontSize: 20, fontWeight: '800', color: colors.ink },
  empty: { color: colors.muted },
  complete: { alignItems: 'center', backgroundColor: pastels.mint },
  doneImage: { width: 200, height: 140 },
});
