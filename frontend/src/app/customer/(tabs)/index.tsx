import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth';
import { Header } from '@/components/Header';
import { Button, Card, Loading, Muted, Notice, ProductImage, Screen, Title, type Tone } from '@/components/ui';
import { useCustomerAction, useCustomerHome, type OrderLine, type Subscription } from '@/customer/api';
import { flash } from '@/flash';
import { formatClock, formatDay, formatRupees, frequencyLabel } from '@/format';
import { colors } from '@/theme';

export default function CustomerHome() {
  const { signOut } = useAuth();
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [notice, setNotice] = useState<{ tone: Tone; text: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      // Show a message left by the previous screen, and drop any older one.
      const text = flash.take();
      setNotice(text ? { tone: 'success', text } : null);
    }, []),
  );

  if (!home) return <Loading error={error} onRetry={reload} />;

  const day = home.firstEditableDate;
  const tomorrowLocked = day !== home.tomorrow;
  const cutoff = formatClock(home.cutoffTime);

  const act = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      setNotice({ tone: 'success', text: success });
      await reload();
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
  };

  const skip = (sub: Subscription) =>
    act(
      () => run(`/customer/subscriptions/${sub.id}/pauses`, 'POST', { fromDate: day, toDate: day }),
      `${sub.product.name} skipped on ${formatDay(day)}. You won't be charged for it.`,
    );

  const undoSkip = (sub: Subscription, pauseId: string) =>
    act(() => run(`/customer/pauses/${pauseId}`, 'DELETE'), `${sub.product.name} will be delivered on ${formatDay(day)}.`);

  return (
    <Screen header={<Header title="Worli Dairy" />}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>Hello, {home.profile.name.split(' ')[0]}</Text>
          <Muted>Fresh A2 milk at your door, 5–7 AM</Muted>
        </View>
        <View style={styles.wallet}>
          <Text style={styles.walletLabel}>Wallet</Text>
          <Text style={styles.walletAmount}>{formatRupees(home.walletBalancePaise)}</Text>
        </View>
      </View>

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {tomorrowLocked ? (
        <Notice tone="warning">
          It's past the {cutoff} cutoff, so tomorrow's order ({formatDay(home.tomorrow)}) is locked. Any change you make now
          applies from <Text style={styles.bold}>{formatDay(day)}</Text>.
        </Notice>
      ) : (
        <Notice tone="info">
          You can change tomorrow's order ({formatDay(home.tomorrow)}) until <Text style={styles.bold}>{cutoff} tonight</Text>.
        </Notice>
      )}

      {!home.profile.address && (
        <Card>
          <Title>Add your delivery address</Title>
          <Muted>We need it before your first delivery.</Muted>
          <Button title="Add address" onPress={() => router.push('/customer/profile')} />
        </Card>
      )}

      <OrderCard
        title={`Tomorrow, ${formatDay(home.tomorrow)}`}
        badge={tomorrowLocked ? 'Locked' : `Change until ${cutoff}`}
        lines={home.tomorrowOrder}
      />
      {tomorrowLocked && <OrderCard title={formatDay(day)} badge="You can still change this" lines={home.editableOrder} />}

      <Title>My subscriptions</Title>
      {home.subscriptions.length === 0 && (
        <Card>
          <Muted>You have no subscription yet. Choose a product to get fresh milk every morning.</Muted>
          <Button title="Start a subscription" onPress={() => router.push('/customer/products')} />
        </Card>
      )}
      {home.subscriptions.map((sub) => {
        const skipPause = sub.pauses.find((p) => p.fromDate === day && p.toDate === day);
        const vacation = sub.pauses.find((p) => p !== skipPause);
        return (
          <Card key={sub.id}>
            <Pressable style={styles.row} onPress={() => router.push({ pathname: '/customer/subscription', params: { id: sub.id } })}>
              <ProductImage name={sub.product.imageUrl} />
              <View style={{ flex: 1 }}>
                <Text style={styles.product}>
                  {sub.product.name} {sub.product.unit}
                </Text>
                <Muted>
                  {sub.quantity} × {frequencyLabel(sub.frequency, sub.weekdays)} · {formatRupees(sub.product.pricePaise)} each
                </Muted>
                {sub.startDate > home.tomorrow && <Muted>Starts {formatDay(sub.startDate)}</Muted>}
                {vacation && (
                  <Text style={styles.paused}>
                    Paused {formatDay(vacation.fromDate)} – {formatDay(vacation.toDate)}
                  </Text>
                )}
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            {skipPause ? (
              <View style={styles.row}>
                <Text style={[styles.paused, { flex: 1 }]}>Skipped on {formatDay(day)}</Text>
                <Button small variant="secondary" title="Undo" disabled={busy} onPress={() => undoSkip(sub, skipPause.id)} />
              </View>
            ) : (
              sub.quantityOnFirstEditable > 0 && (
                <Button small variant="secondary" title={`Skip ${formatDay(day)}`} disabled={busy} onPress={() => skip(sub)} />
              )
            )}
          </Card>
        );
      })}

      <View style={styles.actions}>
        {home.subscriptions.length > 0 && (
          <View style={{ flex: 1 }}>
            <Button title="Add a product" variant="secondary" onPress={() => router.push('/customer/products')} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Button
            title={`Extra for ${formatDay(day)}`}
            variant="secondary"
            onPress={() => router.push({ pathname: '/customer/products', params: { mode: 'addon' } })}
          />
        </View>
      </View>

      <Button title="Delivery calendar" variant="secondary" onPress={() => router.push('/customer/calendar')} />

      {home.profile.address !== '' && (
        <Card>
          <View style={styles.row}>
            <Title>Delivery details</Title>
            <View style={{ flex: 1 }} />
            <Button small variant="secondary" title="Edit" onPress={() => router.push('/customer/profile')} />
          </View>
          <Text style={styles.text}>{home.profile.address}</Text>
          <Muted>{home.profile.instructions || 'No delivery instructions'}</Muted>
        </Card>
      )}

      <Button title="Sign out" variant="secondary" onPress={signOut} />
    </Screen>
  );
}

function OrderCard({ title, badge, lines }: { title: string; badge: string; lines: OrderLine[] }) {
  const total = lines.reduce((sum, l) => sum + l.quantity * l.product.pricePaise, 0);
  return (
    <Card>
      <View style={styles.row}>
        <Title>{title}</Title>
        <View style={{ flex: 1 }} />
        <Text style={styles.badge}>{badge}</Text>
      </View>
      {lines.length === 0 ? (
        <Muted>No delivery</Muted>
      ) : (
        <>
          {lines.map((line) => (
            <View key={line.productId} style={styles.row}>
              <ProductImage name={line.product.imageUrl} size={40} />
              <Text style={[styles.text, { flex: 1 }]}>
                {line.product.name} {line.product.unit}
              </Text>
              <Text style={styles.bold}>× {line.quantity}</Text>
            </View>
          ))}
          <Muted>Estimated {formatRupees(total)}, charged only if delivered</Muted>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  hello: { fontSize: 24, fontWeight: '700', color: colors.navy },
  wallet: { backgroundColor: colors.navy, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'flex-end' },
  walletLabel: { color: colors.gold, fontSize: 12 },
  walletAmount: { color: colors.white, fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  product: { fontSize: 16, fontWeight: '600', color: colors.text },
  text: { color: colors.text },
  bold: { fontWeight: '700', color: colors.text },
  paused: { color: colors.orange, fontWeight: '600' },
  chevron: { fontSize: 28, color: colors.muted },
  badge: { fontSize: 12, color: colors.navy, backgroundColor: '#eef0f8', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, overflow: 'hidden' },
  actions: { flexDirection: 'row', gap: 10 },
});
