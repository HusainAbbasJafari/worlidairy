import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAdmin, useAdminSend, type AdminProduct } from '@/admin/api';
import { Header } from '@/components/Header';
import { Card, IconButton, Loading, Muted, Notice, ProductImage, Screen } from '@/components/ui';
import { formatRupees } from '@/format';
import { colors, pastels } from '@/theme';

export default function AdminProducts() {
  const { data, error, reload } = useAdmin<{ products: AdminProduct[] }>('/admin/products');
  const { send, busy } = useAdminSend();
  const [message, setMessage] = useState('');
  if (!data) return <Loading error={error} onRetry={reload} />;

  const toggle = async (product: AdminProduct) => {
    try {
      await send(`/admin/products/${product.id}`, 'PUT', { active: !product.active });
      setMessage('');
    } catch (e) {
      setMessage((e as Error).message);
    }
    await reload();
  };

  return (
    <Screen header={<Header title="Products" right={<IconButton icon="plus" label="Add product" tint={colors.sun} onPress={() => router.push('/admin/product')} />} />}>
      {message ? <Notice tone="error">{message}</Notice> : null}
      <Muted>Tap a product to edit it. A new price applies to orders that have not locked yet; locked orders keep their price.</Muted>
      {data.products.map((p) => (
        <Pressable key={p.id} onPress={() => router.push({ pathname: '/admin/product', params: { id: p.id } })}>
          <Card style={[styles.row, !p.active && { opacity: 0.6 }]}>
            <ProductImage name={p.imageUrl} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{p.name}</Text>
              <Text style={styles.small}>
                {p.unit} · {p.subscribers} {p.subscribers === 1 ? 'subscriber' : 'subscribers'}
              </Text>
              <Text style={styles.price}>{formatRupees(p.pricePaise)}</Text>
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: p.active }}
              accessibilityLabel={`${p.name} ${p.unit} on sale`}
              disabled={busy}
              onPress={() => toggle(p)}
              style={[styles.toggle, { backgroundColor: p.active ? pastels.mint : pastels.rose }]}
            >
              <Text style={styles.toggleText}>{p.active ? 'On sale' : 'Off'}</Text>
            </Pressable>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontWeight: '800', color: colors.ink },
  small: { color: colors.muted, fontSize: 13 },
  price: { fontWeight: '800', color: colors.ink, marginTop: 2 },
  toggle: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  toggleText: { fontWeight: '700', color: colors.ink },
});
