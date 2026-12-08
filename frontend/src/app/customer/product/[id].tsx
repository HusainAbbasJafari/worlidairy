import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Button, Chip, IconButton, Loading, Muted, Notice, Price, ProductImage, Screen, Stepper, type Tone } from '@/components/ui';
import { useCustomerAction, useCustomerHome, useProducts } from '@/customer/api';
import { familyOf } from '@/customer/catalog';
import { formatDay, formatRupees, frequencyLabel } from '@/format';
import { colors, pastels, shadow } from '@/theme';

type Mode = 'subscribe' | 'once';

export default function ProductDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { home, error, reload } = useCustomerHome();
  const catalogue = useProducts();
  const { run, busy } = useCustomerAction();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('subscribe');
  const [count, setCount] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: Tone; text: string } | null>(null);
  const [favouriteShown, setFavouriteShown] = useState<boolean | null>(null);

  const product = catalogue.products?.find((p) => p.id === id);
  if (!home || !product) {
    const missing = catalogue.products && !product ? 'This product is no longer available.' : '';
    return <Loading error={error || catalogue.error || missing} onRetry={() => (reload(), catalogue.reload())} />;
  }

  const family = familyOf(product);
  const sizes = catalogue.products!.filter((p) => p.name === product.name);
  const subscription = home.subscriptions.find((s) => s.product.id === product.id);
  const day = home.firstEditableDate;
  const booked = home.addOns.find((a) => a.productId === product.id && a.date === day)?.quantity ?? 0;
  const quantity = count ?? (mode === 'once' ? booked || 1 : 1);
  const favourite = favouriteShown ?? home.favouriteIds.includes(product.id);
  const myStars = home.myRatings.find((r) => r.productId === product.id)?.stars ?? 0;
  const canRate = home.ratableProductIds.includes(product.id);
  const rating = product.rating;

  // The heart changes at once; the server catches up.
  const toggleFavourite = async () => {
    setFavouriteShown(!favourite);
    try {
      await run(`/customer/favourites/${product.id}`, favourite ? 'DELETE' : 'PUT');
      await reload();
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
    setFavouriteShown(null);
  };

  const rate = async (stars: number) => {
    try {
      await run(`/customer/ratings/${product.id}`, 'PUT', { stars });
      await Promise.all([reload(), catalogue.reload()]);
      setNotice({ tone: 'success', text: `Thanks! You gave ${product.name} ${stars} star${stars > 1 ? 's' : ''}.` });
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
  };

  const pick = (next: Mode) => {
    setMode(next);
    setCount(null);
    setNotice(null);
  };

  const saveOnce = async () => {
    try {
      await run('/customer/addons', 'PUT', { productId: product.id, date: day, quantity });
      setNotice({
        tone: 'success',
        text: quantity ? `${quantity} × ${product.name} will come with your order on ${formatDay(day)}.` : `Removed from ${formatDay(day)}.`,
      });
      setCount(null);
      await reload();
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
  };

  return (
    <View style={styles.fill}>
      <Screen header={<Header title="Product details" back="/customer/products" overlap={110} />}>
        <View style={styles.hero}>
          <View style={[styles.halo, { borderColor: family.tint }]}>
            <ProductImage name={product.imageUrl} photo={product.photoUrl} size={190} />
          </View>
        </View>

        <View style={styles.titleRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name}>{product.name}</Text>
            <Muted>{product.unit}</Muted>
          </View>
          <IconButton
            icon="heart"
            label={favourite ? 'Remove from favourites' : 'Save to favourites'}
            onPress={toggleFavourite}
            tint={favourite ? pastels.rose : colors.white}
            color={favourite ? colors.coral : colors.muted}
          />
        </View>

        <View style={styles.priceRow}>
          <Price paise={product.pricePaise} size={30} />
          <View style={styles.rating}>
            <Icon name="star" size={16} color={colors.sunDeep} />
            <Text style={styles.ratingText}>
              {rating?.average != null ? `${rating.average.toFixed(1)} · ${rating.count} rating${rating.count > 1 ? 's' : ''}` : 'No ratings yet'}
            </Text>
          </View>
        </View>

        <View style={styles.delivery}>
          <Icon name="sun" size={18} color={colors.mint} />
          <Text style={styles.deliveryText}>At your door before 7 AM, charged only if delivered</Text>
        </View>

        {sizes.length > 1 && (
          <View style={styles.wrap}>
            {sizes.map((size) => (
              <Chip key={size.id} label={size.unit} selected={size.id === product.id} onPress={() => router.setParams({ id: size.id })} />
            ))}
          </View>
        )}

        <View style={styles.wrap}>
          {product.highlights.map((h) => (
            <View key={h} style={[styles.highlight, { backgroundColor: family.tint }]}>
              <Icon name="leaf" size={14} color={colors.mint} />
              <Text style={styles.highlightText}>{h}</Text>
            </View>
          ))}
        </View>

        {product.description !== '' && <Text style={styles.about}>{product.description}</Text>}

        {canRate && (
          <View style={styles.rateBox}>
            <Text style={styles.rateTitle}>{myStars ? 'Your rating' : 'You have had this. How was it?'}</Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} onPress={() => rate(n)} disabled={busy} hitSlop={4}>
                  <Icon name="star" size={30} color={n <= myStars ? colors.sunDeep : '#c9d3e3'} />
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={styles.segment}>
          {(['subscribe', 'once'] as const).map((m) => (
            <Pressable key={m} onPress={() => pick(m)} style={[styles.segmentItem, mode === m && styles.segmentActive]}>
              <Text style={[styles.segmentText, mode === m && styles.segmentTextActive]}>{m === 'subscribe' ? 'Every morning' : 'Just once'}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'subscribe' ? (
          subscription ? (
            <Notice tone="success">
              You get {subscription.quantity} × {frequencyLabel(subscription.frequency, subscription.weekdays).toLowerCase()}.
            </Notice>
          ) : (
            <Muted>A delivery every morning, or on the days you choose. Pause or skip any day before the 8 PM cutoff.</Muted>
          )
        ) : (
          <Muted>
            Comes once with your order on {formatDay(day)}
            {booked ? `. You have ${booked} added already.` : '.'}
          </Muted>
        )}
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      </Screen>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {mode === 'subscribe' && subscription ? (
          <View style={{ flex: 1 }}>
            <Button
              title="Manage subscription"
              onPress={() => router.push({ pathname: '/customer/subscription', params: { id: subscription.id } })}
            />
          </View>
        ) : (
          <>
            <Stepper value={quantity} min={mode === 'once' ? 0 : 1} onChange={setCount} disabled={busy} />
            <View style={{ flex: 1 }}>
              {mode === 'subscribe' ? (
                <Button
                  title="Subscribe"
                  icon="calendar"
                  onPress={() => router.push({ pathname: '/customer/subscribe', params: { productId: product.id, quantity } })}
                />
              ) : (
                <Button
                  title={quantity === 0 ? 'Remove' : `Add · ${formatRupees(product.pricePaise * quantity)}`}
                  icon="bag"
                  disabled={busy || quantity === booked}
                  onPress={saveOnce}
                />
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.page },
  hero: { alignItems: 'center', marginTop: -140 },
  halo: { backgroundColor: colors.white, borderRadius: 999, borderWidth: 10, padding: 18, ...shadow },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: pastels.butter, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  ratingText: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  rateBox: { backgroundColor: colors.white, borderRadius: 22, padding: 16, gap: 10, alignItems: 'center', ...shadow },
  rateTitle: { color: colors.ink, fontWeight: '700' },
  stars: { flexDirection: 'row', gap: 10 },
  name: { fontSize: 24, fontWeight: '800', color: colors.ink },
  delivery: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: pastels.mint, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, alignSelf: 'flex-start' },
  deliveryText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  highlightText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  about: { color: colors.muted, lineHeight: 22, fontSize: 15 },
  segment: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 999, padding: 4, borderWidth: 1.5, borderColor: colors.line },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 999 },
  segmentActive: { backgroundColor: colors.ink },
  segmentText: { color: colors.ink, fontWeight: '600' },
  segmentTextActive: { color: colors.white },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    ...shadow,
  },
});
