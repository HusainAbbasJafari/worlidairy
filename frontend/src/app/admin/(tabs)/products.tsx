import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { offerStatus, useAdmin, useAdminSend, type AdminOffer, type AdminProduct } from '@/admin/api';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Card, IconButton, Loading, Muted, Notice, ProductImage, Screen } from '@/components/ui';
import { formatRupees } from '@/format';
import { colors, pastels } from '@/theme';

export default function AdminProducts() {
  const { data, error, reload } = useAdmin<{ products: AdminProduct[] }>('/admin/products');
  const offers = useAdmin<{ offers: AdminOffer[] }>('/admin/offers');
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
      <Pressable onPress={() => router.push('/admin/offers')} accessibilityRole="button" accessibilityLabel="Offers">
        <Card style={[styles.row, { backgroundColor: pastels.butter }]}>
          <View style={styles.offerIcon}>
            <Icon name="gift" size={24} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>Offers</Text>
            <Text style={styles.small}>
              {offers.data
                ? `${offers.data.offers.filter((o) => offerStatus(o).running).length} running · ${offers.data.offers.reduce((n, o) => n + o.uses, 0)} uses so far`
                : 'Recharge bonuses and intro prices'}
            </Text>
          </View>
          <Icon name="forward" size={20} color={colors.muted} />
        </Card>
      </Pressable>
      <Muted>Tap a product to edit it. A new price applies to orders that have not locked yet; locked orders keep their price.</Muted>
      {data.products.map((p) => (
        <Pressable key={p.id} onPress={() => router.push({ pathname: '/admin/product', params: { id: p.id } })}>
          <Card style={[styles.row, !p.active && { opacity: 0.6 }]}>
            <ProductImage name={p.imageUrl} photo={p.photoUrl} size={52} />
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
  offerIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center' },
});
