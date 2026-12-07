import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Header } from '@/components/Header';
import { Button, Card, Loading, Muted, Notice, ProductImage, Screen, Stepper } from '@/components/ui';
import { useCustomerAction, useCustomerHome, useProducts } from '@/customer/api';
import { formatDay, formatRupees } from '@/format';
import { colors } from '@/theme';

// Two uses: the catalogue to subscribe from, or (mode=addon) one-time extras for the next changeable day.
export default function Products() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const addOnMode = mode === 'addon';
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const catalogue = useProducts();
  const products = catalogue.products;

  if (!home || !products) {
    return (
      <Loading
        error={error || catalogue.error}
        onRetry={() => {
          reload();
          catalogue.reload();
        }}
      />
    );
  }

  const day = home.firstEditableDate;
  const booked = (productId: string) => home.addOns.find((a) => a.productId === productId && a.date === day)?.quantity ?? 0;
  const subscribed = (productId: string) => home.subscriptions.find((s) => s.product.id === productId);

  const saveAddOn = async (productId: string, name: string) => {
    const quantity = draft[productId] ?? booked(productId);
    try {
      await run('/customer/addons', 'PUT', { productId, date: day, quantity });
      setMessage({ ok: true, text: quantity ? `${quantity} × ${name} added for ${formatDay(day)}.` : `${name} removed from ${formatDay(day)}.` });
      await reload();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <Screen header={<Header title={addOnMode ? `Extras for ${formatDay(day)}` : 'Shop'} />}>
      {addOnMode && (
        <Notice tone={day === home.tomorrow ? 'info' : 'warning'}>
          One-time extras are delivered with your order on <Text style={{ fontWeight: '700' }}>{formatDay(day)}</Text>
          {day === home.tomorrow ? '.' : ', because tomorrow’s order is already locked.'}
        </Notice>
      )}
      {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}

      {products.map((product) => {
        const existing = subscribed(product.id);
        const quantity = draft[product.id] ?? booked(product.id);
        return (
          <Card key={product.id}>
            <View style={styles.row}>
              <ProductImage name={product.imageUrl} size={72} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{product.name}</Text>
                <Muted>{product.unit}</Muted>
                <Text style={styles.price}>{formatRupees(product.pricePaise)}</Text>
              </View>
            </View>
            {addOnMode ? (
              <View style={styles.row}>
                <Stepper value={quantity} min={0} onChange={(v) => setDraft({ ...draft, [product.id]: v })} />
                <View style={{ flex: 1 }} />
                <Button
                  small
                  title={booked(product.id) ? 'Update' : 'Add'}
                  disabled={busy || quantity === booked(product.id)}
                  onPress={() => saveAddOn(product.id, product.name)}
                />
              </View>
            ) : existing ? (
              <Button
                variant="secondary"
                title="Subscribed · Manage"
                onPress={() => router.push({ pathname: '/customer/subscription', params: { id: existing.id } })}
              />
            ) : (
              <Button title="Subscribe" onPress={() => router.push({ pathname: '/customer/subscribe', params: { productId: product.id } })} />
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  price: { fontSize: 16, fontWeight: '700', color: colors.navy, marginTop: 2 },
});
