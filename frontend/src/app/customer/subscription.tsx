import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Header } from '@/components/Header';
import { DayPicker } from '@/components/DayPicker';
import { Button, Card, Loading, Muted, Notice, ProductImage, Screen, Stepper, Title, type Tone } from '@/components/ui';
import { useCustomerAction, useCustomerHome } from '@/customer/api';
import { flash } from '@/flash';
import { addDays, formatClock, formatDay, formatRupees, frequencyLabel } from '@/format';
import { familyOf } from '@/customer/catalog';
import { colors } from '@/theme';

export default function ManageSubscription() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [quantity, setQuantity] = useState<number | null>(null);
  const [pauseFrom, setPauseFrom] = useState('');
  const [pauseTo, setPauseTo] = useState('');
  const [confirmStop, setConfirmStop] = useState(false);
  const [notice, setNotice] = useState<{ tone: Tone; text: string } | null>(null);

  const sub = home?.subscriptions.find((s) => s.id === id);
  if (!home || !sub) return <Loading error={error || (home ? 'This subscription has ended.' : '')} onRetry={reload} />;

  const first = home.firstEditableDate;
  const from = pauseFrom || first;
  const to = pauseTo && pauseTo >= from ? pauseTo : addDays(from, 6);
  const newQuantity = quantity ?? sub.quantity;
  const locked = first !== home.tomorrow;

  const act = async (action: () => Promise<{ appliedFrom?: string }>, success: (day: string) => string) => {
    try {
      const { appliedFrom } = await action();
      setNotice({ tone: 'success', text: success(appliedFrom ?? first) });
      await reload();
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
  };

  const stop = async () => {
    try {
      const { appliedFrom } = await run(`/customer/subscriptions/${sub.id}`, 'DELETE');
      flash.set(`${sub.product.name} stopped. No deliveries from ${formatDay(appliedFrom ?? first)}.`);
      router.dismissTo('/customer');
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
  };

  return (
    <Screen header={<Header title="Manage subscription" back="/customer" />}>
      <Card>
        <View style={styles.row}>
          <View style={[styles.thumb, { backgroundColor: familyOf(sub.product).tint }]}>
            <ProductImage name={sub.product.imageUrl} photo={sub.product.photoUrl} size={60} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>
              {sub.product.name} {sub.product.unit}
            </Text>
            <Muted>
              {sub.quantity} × {frequencyLabel(sub.frequency, sub.weekdays)} · {formatRupees(sub.product.pricePaise)} each
            </Muted>
          </View>
        </View>
      </Card>

      <Notice tone={locked ? 'warning' : 'info'}>
        {locked
          ? `It's past the ${formatClock(home.cutoffTime)} cutoff. Tomorrow (${formatDay(home.tomorrow)}) is locked, so changes here apply from ${formatDay(first)}.`
          : `Changes made before ${formatClock(home.cutoffTime)} tonight apply from tomorrow, ${formatDay(first)}.`}
      </Notice>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      <Card>
        <Title>Change quantity</Title>
        <View style={styles.row}>
          <Stepper value={newQuantity} onChange={setQuantity} />
          <View style={{ flex: 1 }} />
          <Button
            small
            title="Save"
            disabled={busy || newQuantity === sub.quantity}
            onPress={() =>
              act(
                () => run(`/customer/subscriptions/${sub.id}/quantity`, 'POST', { quantity: newQuantity }),
                (day) => `You'll get ${newQuantity} from ${formatDay(day)}.`,
              )
            }
          />
        </View>
      </Card>

      <Card>
        <Title>Going away?</Title>
        <Muted>Pause deliveries for a few days. You are not charged for paused days.</Muted>
        <Text style={styles.label}>From</Text>
        <DayPicker from={first} days={30} value={from} onChange={setPauseFrom} />
        <Text style={styles.label}>Until (including)</Text>
        <DayPicker from={from} days={30} value={to} onChange={setPauseTo} />
        <Button
          title={`Pause ${formatDay(from)} – ${formatDay(to)}`}
          disabled={busy}
          onPress={() =>
            act(
              () => run(`/customer/subscriptions/${sub.id}/pauses`, 'POST', { fromDate: from, toDate: to }),
              () => `Paused from ${formatDay(from)} to ${formatDay(to)}.`,
            )
          }
        />
      </Card>

      {sub.pauses.length > 0 && (
        <Card>
          <Title>Upcoming pauses</Title>
          {sub.pauses.map((pause) => (
            <View key={pause.id} style={styles.row}>
              <Text style={[styles.text, { flex: 1 }]}>
                {pause.fromDate === pause.toDate
                  ? `Skip ${formatDay(pause.fromDate)}`
                  : `${formatDay(pause.fromDate)} – ${formatDay(pause.toDate)}`}
              </Text>
              {pause.toDate >= first && (
                <Button
                  small
                  variant="secondary"
                  title="Resume"
                  disabled={busy}
                  onPress={() =>
                    act(
                      () => run(`/customer/pauses/${pause.id}`, 'DELETE'),
                      (day) => `Deliveries resume from ${formatDay(day > pause.fromDate ? day : pause.fromDate)}.`,
                    )
                  }
                />
              )}
            </View>
          ))}
        </Card>
      )}

      <Card>
        <Title>Stop subscription</Title>
        {confirmStop ? (
          <>
            <Text style={styles.text}>
              Stop {sub.product.name}? Your last delivery will be {formatDay(addDays(first, -1))} if one is due.
            </Text>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button variant="secondary" title="Keep it" onPress={() => setConfirmStop(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button variant="danger" title="Yes, stop" disabled={busy} onPress={stop} />
              </View>
            </View>
          </>
        ) : (
          <Button variant="danger" title="Stop subscription" onPress={() => setConfirmStop(true)} />
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { borderRadius: 18, padding: 6 },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink },
  text: { color: colors.ink },
  label: { fontWeight: '700', color: colors.ink, marginTop: 4 },
});
