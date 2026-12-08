import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Chip, ChipRow, Loading, Muted, Notice, Screen } from '@/components/ui';
import { useCustomerHome, useExtras, useProducts, type Product } from '@/customer/api';
import { families, type Family } from '@/customer/catalog';
import { ProductCard } from '@/customer/ProductCard';
import { ProductSheet } from '@/customer/ProductSheet';
import { formatClock, formatDay } from '@/format';
import { colors, shadow } from '@/theme';

export default function Shop() {
  const { home, error, reload } = useCustomerHome();
  const catalogue = useProducts();
  const extras = useExtras(home, reload);
  const [search, setSearch] = useState('');
  const [family, setFamily] = useState<Family | 'saved' | null>(null);
  const [open, setOpen] = useState<Product | null>(null);
  const [done, setDone] = useState('');

  if (!home || !catalogue.products) {
    return <Loading error={error || catalogue.error} onRetry={() => (reload(), catalogue.reload())} />;
  }

  const words = search.trim().toLowerCase();
  const favourites = new Set(home.favouriteIds);
  const shown = catalogue.products.filter(
    (p) =>
      (!family || (family === 'saved' ? favourites.has(p.id) : p.imageUrl === family)) &&
      (!words || `${p.name} ${p.unit}`.toLowerCase().includes(words)),
  );
  const subscribed = new Set(home.subscriptions.map((s) => s.product.id));
  const rows = Array.from({ length: Math.ceil(shown.length / 2) }, (_, i) => shown.slice(i * 2, i * 2 + 2));

  return (
    <Screen
      header={
        <Header title="Fresh from the farm">
          <View style={styles.search}>
            <Icon name="search" size={20} color={colors.muted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search milk, ghee, paneer…"
              placeholderTextColor={colors.muted}
            />
          </View>
        </Header>
      }
    >
      <ChipRow>
        <Chip label="All" selected={!family} onPress={() => setFamily(null)} />
        {favourites.size > 0 && <Chip label="♥ Favourites" selected={family === 'saved'} onPress={() => setFamily('saved')} />}
        {(Object.keys(families) as Family[]).map((f) => (
          <Chip key={f} label={families[f].label} selected={family === f} onPress={() => setFamily(f)} />
        ))}
      </ChipRow>

      <Muted>
        Tap a product to add it once to {formatDay(extras.day)} or to subscribe.
      </Muted>
      {extras.day !== home.tomorrow && (
        <Notice tone="warning">Tomorrow's order locked at {formatClock(home.cutoffTime)}, so extras now go with {formatDay(extras.day)}.</Notice>
      )}
      {extras.error !== '' && <Notice tone="error">{extras.error}</Notice>}
      {done !== '' && <Notice tone="success">{done}</Notice>}

      {rows.map((row) => (
        <View key={row[0]!.id} style={styles.row}>
          {row.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              extra={extras.quantityOf(product.id)}
              onExtra={(q) => extras.setQuantity(product.id, q)}
              subscribed={subscribed.has(product.id)}
              favourite={favourites.has(product.id)}
              onOpen={setOpen}
            />
          ))}
          {row.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
      {shown.length === 0 && <Muted>{words ? `Nothing matches "${search}".` : 'Nothing here yet.'}</Muted>}
      <ProductSheet
        product={open}
        products={catalogue.products}
        home={home}
        onClose={() => setOpen(null)}
        onDone={(message) => (setDone(message), reload())}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 50,
    ...shadow,
  },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, height: '100%' },
  row: { flexDirection: 'row', gap: 12 },
});
