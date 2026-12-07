import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Header } from '@/components/Header';
import { DayPicker } from '@/components/DayPicker';
import { Button, Card, Chip, Loading, Muted, Notice, Price, ProductImage, Screen, Stepper, Title } from '@/components/ui';
import { useCustomerAction, useCustomerHome, useProducts } from '@/customer/api';
import { flash } from '@/flash';
import { formatClock, formatDay, formatRupees, frequencyLabel, WEEKDAY_NAMES } from '@/format';
import { familyOf } from '@/customer/catalog';
import { colors } from '@/theme';

const frequencies = [
  { value: 'DAILY', label: 'Every day' },
  { value: 'ALTERNATE', label: 'Alternate days' },
  { value: 'WEEKDAYS', label: 'Chosen days' },
] as const;

export default function Subscribe() {
  const params = useLocalSearchParams<{ productId: string; quantity?: string }>();
  const productId = params.productId;
  const { home, error, reload } = useCustomerHome();
  const { products } = useProducts();
  const { run, busy } = useCustomerAction();
  const [quantity, setQuantity] = useState(Math.min(20, Math.max(1, Number(params.quantity) || 1)));
  const [frequency, setFrequency] = useState<(typeof frequencies)[number]['value']>('DAILY');
  const [weekdays, setWeekdays] = useState<number[]>([1, 3, 5]);
  const [startDate, setStartDate] = useState('');
  const [message, setMessage] = useState('');

  const product = products?.find((p) => p.id === productId);
  if (!home || !product) return <Loading error={error} onRetry={reload} />;

  const start = startDate || home.firstEditableDate;
  const toggleDay = (day: number) =>
    setWeekdays(weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day]);

  const submit = async () => {
    try {
      const { appliedFrom } = await run('/customer/subscriptions', 'POST', {
        productId: product.id,
        quantity,
        frequency,
        weekdays: frequency === 'WEEKDAYS' ? weekdays : [],
        startDate: start,
      });
      flash.set(`Subscribed to ${product.name}. First delivery ${formatDay(appliedFrom ?? start)}.`);
      router.dismissTo('/customer');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <Screen header={<Header title="New subscription" back="/customer/products" />}>
      <Card>
        <View style={styles.row}>
          <View style={[styles.thumb, { backgroundColor: familyOf(product).tint }]}>
            <ProductImage name={product.imageUrl} size={68} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{product.name}</Text>
            <Muted>{product.unit}</Muted>
            <Price paise={product.pricePaise} suffix="each" size={20} />
          </View>
        </View>
      </Card>

      {!home.profile.address && (
        <Notice tone="warning">Add your delivery address before subscribing.</Notice>
      )}

      <Title>How many each time?</Title>
      <Stepper value={quantity} onChange={setQuantity} />

      <Title>How often?</Title>
      <View style={styles.wrap}>
        {frequencies.map((f) => (
          <Chip key={f.value} label={f.label} selected={frequency === f.value} onPress={() => setFrequency(f.value)} />
        ))}
      </View>
      {frequency === 'WEEKDAYS' && (
        <View style={styles.wrap}>
          {[1, 2, 3, 4, 5, 6, 0].map((day) => (
            <Chip key={day} label={WEEKDAY_NAMES[day]!} selected={weekdays.includes(day)} onPress={() => toggleDay(day)} />
          ))}
        </View>
      )}

      <Title>Start from</Title>
      <DayPicker from={home.firstEditableDate} days={14} value={start} onChange={setStartDate} />
      {home.firstEditableDate !== home.tomorrow && (
        <Muted>
          It's past the {formatClock(home.cutoffTime)} cutoff, so the earliest start is {formatDay(home.firstEditableDate)}.
        </Muted>
      )}

      <Card>
        <Text style={styles.summary}>
          {quantity} × {product.name} {product.unit}, {frequencyLabel(frequency, weekdays).toLowerCase()}, from {formatDay(start)}
        </Text>
        <Muted>
          {formatRupees(product.pricePaise * quantity)} per delivery, paid from your wallet after each delivery.
        </Muted>
      </Card>

      {message !== '' && <Notice tone="error">{message}</Notice>}
      {home.profile.address ? (
        <Button title={busy ? 'Please wait…' : 'Confirm subscription'} disabled={busy} onPress={submit} />
      ) : (
        <Button title="Add delivery address" onPress={() => router.push('/customer/profile')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { borderRadius: 18, padding: 6 },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink },
  summary: { fontSize: 16, fontWeight: '700', color: colors.ink },
});
