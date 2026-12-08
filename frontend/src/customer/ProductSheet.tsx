import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { Button, Price, ProductImage, Stepper } from '@/components/ui';
import { formatDay, formatRupees, frequencyLabel } from '@/format';
import { colors, pastels } from '@/theme';
import { useCustomerAction, type CustomerHome, type Product } from './api';
import { familyOf } from './catalog';

export type SheetMode = 'once' | 'subscribe';

/**
 * A product's quick view, sliding up from the bottom: photo, price, what it is, and the two ways to get it:
 * once with the next order, or every morning. Prices and dates come from the server; nothing is charged here.
 */
export function ProductSheet({
  product,
  products,
  home,
  mode: startMode = 'once',
  onClose,
  onDone,
}: {
  product: Product | null;
  /** The catalogue, for the other pack sizes of the same product. */
  products: Product[];
  home: CustomerHome;
  mode?: SheetMode;
  onClose: () => void;
  /** After a change was saved: a message for the screen, which reloads its data. */
  onDone: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { run, busy } = useCustomerAction();
  const slide = useRef(new Animated.Value(height)).current;
  const [shown, setShown] = useState<Product | null>(product);
  const [mode, setMode] = useState<SheetMode>(startMode);
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState('');

  // Opening slides the panel up; a new product resets the choices.
  useEffect(() => {
    if (!product) return;
    setShown(product);
    setMode(startMode);
    setCount(null);
    setError('');
    slide.setValue(height);
    Animated.timing(slide, { toValue: 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [product, startMode, height, slide]);

  const close = () => Animated.timing(slide, { toValue: height, duration: 200, useNativeDriver: false }).start(onClose);

  if (!shown) return null;
  const family = familyOf(shown);
  const day = home.firstEditableDate;
  const sizes = products.filter((p) => p.name === shown.name);
  const subscription = home.subscriptions.find((s) => s.product.id === shown.id);
  const booked = home.addOns.find((a) => a.productId === shown.id && a.date === day)?.quantity ?? 0;
  const quantity = count ?? (mode === 'once' ? booked || 1 : 1);
  const welcome = home.offers.find((o) => o.type === 'INTRO_PRICE' && o.productId === shown.id);
  const rating = shown.rating;

  const saveOnce = async () => {
    try {
      await run('/customer/addons', 'PUT', { productId: shown.id, date: day, quantity });
      onDone(quantity ? `${quantity} × ${shown.name} ${shown.unit} added to ${formatDay(day)}.` : `${shown.name} removed from ${formatDay(day)}.`);
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const go = (to: () => void) => {
    onClose();
    to();
  };

  return (
    <Modal visible={product !== null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close" />
      <Animated.View style={[styles.sheet, { maxHeight: height * 0.9, transform: [{ translateY: slide }] }]}>
        <View style={styles.grabber} />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={[styles.hero, { backgroundColor: family.tint }]}>
            <ProductImage name={shown.imageUrl} photo={shown.photoUrl} size={170} />
            <Pressable style={styles.close} onPress={close} accessibilityLabel="Close">
              <Icon name="close" size={18} />
            </Pressable>
            {rating?.average != null && (
              <View style={styles.rating}>
                <Icon name="star" size={14} color={colors.white} />
                <Text style={styles.ratingText}>{rating.average.toFixed(1)}</Text>
                <Text style={styles.ratingCount}>({rating.count})</Text>
              </View>
            )}
          </View>

          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{shown.name}</Text>
              <Text style={styles.unit}>{shown.unit}</Text>
            </View>
            <Price paise={shown.pricePaise} size={26} />
          </View>

          {sizes.length > 1 && (
            <View style={styles.wrap}>
              {sizes.map((size) => (
                <Pressable
                  key={size.id}
                  onPress={() => (setShown(size), setCount(null))}
                  style={[styles.size, size.id === shown.id && styles.sizeOn]}
                >
                  <Text style={styles.sizeUnit}>{size.unit}</Text>
                  <Text style={styles.sizePrice}>{formatRupees(size.pricePaise)}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {welcome && (
            <View style={styles.offer}>
              <Icon name="tag" size={18} color={colors.mint} />
              <Text style={styles.offerText}>
                <Text style={styles.bold}>{welcome.name}. </Text>
                {`Subscribe and pay ${formatRupees(welcome.valuePaise)} for one a day, for your first ${welcome.daysLeft || welcome.days} delivery days.`}
              </Text>
            </View>
          )}

          {shown.highlights.length > 0 && (
            <View style={styles.wrap}>
              {shown.highlights.map((h) => (
                <View key={h} style={[styles.highlight, { backgroundColor: family.tint }]}>
                  <Icon name="leaf" size={13} color={colors.mint} />
                  <Text style={styles.highlightText}>{h}</Text>
                </View>
              ))}
            </View>
          )}
          {shown.description !== '' && (
            <Text style={styles.about} numberOfLines={3}>
              {shown.description}
            </Text>
          )}
          <Pressable onPress={() => go(() => router.push({ pathname: '/customer/product/[id]', params: { id: shown.id } }))}>
            <Text style={styles.link}>Full details and reviews</Text>
          </Pressable>

          <View style={styles.segment}>
            {(['once', 'subscribe'] as const).map((m) => (
              <Pressable key={m} onPress={() => (setMode(m), setCount(null), setError(''))} style={[styles.segmentItem, mode === m && styles.segmentOn]}>
                <Icon name={m === 'once' ? 'bag' : 'calendar'} size={16} color={mode === m ? colors.white : colors.ink} />
                <Text style={[styles.segmentText, mode === m && styles.segmentTextOn]}>{m === 'once' ? 'Just once' : 'Every morning'}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.note}>
            <Icon name="sun" size={16} color={colors.mint} />
            <Text style={styles.noteText}>
              {mode === 'once'
                ? `Comes with your order on ${formatDay(day)}${booked ? ` (you have ${booked} added)` : ''}. Paid from your wallet only if delivered.`
                : subscription
                  ? `You get ${subscription.quantity} × ${frequencyLabel(subscription.frequency, subscription.weekdays).toLowerCase()}.`
                  : 'Every morning before 7 AM, or on the days you pick. Skip or pause any day before the 8 PM cutoff.'}
            </Text>
          </View>
          {error !== '' && <Text style={styles.error}>{error}</Text>}
        </ScrollView>

        <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          {mode === 'subscribe' && subscription ? (
            <View style={{ flex: 1 }}>
              <Button title="Manage subscription" icon="edit" onPress={() => go(() => router.push({ pathname: '/customer/subscription', params: { id: subscription.id } }))} />
            </View>
          ) : (
            <>
              <Stepper value={quantity} min={mode === 'once' ? 0 : 1} onChange={setCount} disabled={busy} />
              <View style={{ flex: 1 }}>
                {mode === 'once' ? (
                  <Button
                    title={busy ? 'Adding…' : quantity === 0 ? 'Remove' : `Add · ${formatRupees(shown.pricePaise * quantity)}`}
                    icon="bag"
                    disabled={busy || quantity === booked}
                    onPress={saveOnce}
                  />
                ) : (
                  <Button
                    title="Subscribe"
                    icon="calendar"
                    onPress={() => go(() => router.push({ pathname: '/customer/subscribe', params: { productId: shown.id, quantity } }))}
                  />
                )}
              </View>
            </>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17, 22, 45, 0.55)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    backgroundColor: colors.page,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#cfd8e6', marginTop: 10, marginBottom: 4 },
  content: { padding: 16, gap: 14 },
  hero: { borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingVertical: 18 },
  close: { position: 'absolute', top: 12, right: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  rating: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.mint,
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  ratingText: { color: colors.white, fontWeight: '800' },
  ratingCount: { color: colors.white, opacity: 0.85, fontSize: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  name: { fontSize: 22, fontWeight: '800', color: colors.ink },
  unit: { color: colors.muted, marginTop: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: { borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center' },
  sizeOn: { borderColor: colors.sunDeep, backgroundColor: pastels.butter },
  sizeUnit: { fontWeight: '800', color: colors.ink },
  sizePrice: { fontSize: 12, color: colors.muted },
  offer: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: pastels.mint, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#bfead4', borderStyle: 'dashed' },
  offerText: { flex: 1, color: colors.ink, fontSize: 13, lineHeight: 19 },
  bold: { fontWeight: '800' },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 11 },
  highlightText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  about: { color: colors.muted, lineHeight: 21 },
  link: { color: colors.coral, fontWeight: '700' },
  segment: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 999, padding: 4, borderWidth: 1.5, borderColor: colors.line },
  segmentItem: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 999 },
  segmentOn: { backgroundColor: colors.ink },
  segmentText: { color: colors.ink, fontWeight: '700' },
  segmentTextOn: { color: colors.white },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  noteText: { flex: 1, color: colors.ink, opacity: 0.8, fontSize: 13, lineHeight: 19 },
  error: { color: colors.danger, fontWeight: '600' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.line },
});
