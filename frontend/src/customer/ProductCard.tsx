import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Price, ProductImage } from '@/components/ui';
import type { Product } from '@/customer/api';
import { familyOf } from '@/customer/catalog';
import { colors, shadow } from '@/theme';

/**
 * A product tile. Tapping it, or "+", opens the product's quick view (`onOpen`), or its page when there is none.
 * Once something is added, "+" becomes a − n + control for quick changes.
 */
export function ProductCard({
  product,
  extra,
  onExtra,
  subscribed,
  favourite,
  width,
  onOpen,
}: {
  product: Product;
  extra: number;
  onExtra: (quantity: number) => void;
  subscribed?: boolean;
  favourite?: boolean;
  width?: number;
  onOpen?: (product: Product) => void;
}) {
  const family = familyOf(product);
  const open = () => (onOpen ? onOpen(product) : router.push({ pathname: '/customer/product/[id]', params: { id: product.id } }));
  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.card, width ? { width } : styles.grow, pressed && styles.pressed]}>
      <View style={[styles.imageWrap, { backgroundColor: family.tint }]}>
        <ProductImage name={product.imageUrl} photo={product.photoUrl} size={width ? Math.min(118, width - 40) : 110} />
        {subscribed && (
          <View style={styles.tag}>
            <Icon name="check" size={12} color={colors.mint} />
            <Text style={styles.tagText}>Subscribed</Text>
          </View>
        )}
        {favourite && (
          <View style={styles.heart}>
            <Icon name="heart" size={14} color={colors.coral} />
          </View>
        )}
        {product.rating?.average != null && (
          <View style={styles.rating}>
            <Text style={styles.ratingText}>{product.rating.average.toFixed(1)}</Text>
            <Icon name="star" size={11} color={colors.white} />
          </View>
        )}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>
        <Text style={styles.unit}>{product.unit}</Text>
        <View style={styles.bottom}>
          <Price paise={product.pricePaise} size={19} />
          {extra === 0 ? (
            <Pressable accessibilityLabel={`Add ${product.name} ${product.unit}`} style={styles.add} onPress={() => (onOpen ? onOpen(product) : onExtra(1))}>
              <Text style={styles.addText}>ADD</Text>
              <Icon name="plus" size={14} color={colors.mint} />
            </Pressable>
          ) : (
            <View style={styles.counter}>
              <Pressable accessibilityLabel="One less" onPress={() => onExtra(extra - 1)} hitSlop={6}>
                <Icon name="minus" size={16} color={colors.white} />
              </Pressable>
              <Text style={styles.counterText}>{extra}</Text>
              <Pressable accessibilityLabel="One more" onPress={() => onExtra(Math.min(20, extra + 1))} hitSlop={6}>
                <Icon name="plus" size={16} color={colors.white} />
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 22, overflow: 'hidden', ...shadow },
  grow: { flex: 1 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  imageWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 14, minHeight: 140 },
  tag: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  tagText: { fontSize: 10, fontWeight: '700', color: colors.ink },
  heart: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  rating: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.mint,
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 6,
  },
  ratingText: { fontSize: 12, fontWeight: '800', color: colors.white },
  body: { padding: 12, gap: 2 },
  name: { fontSize: 14, fontWeight: '800', color: colors.ink, minHeight: 36 },
  unit: { fontSize: 12, color: colors.muted },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 6 },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1.5,
    borderColor: colors.mint,
    backgroundColor: '#f2fbf6',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  addText: { color: colors.mint, fontWeight: '800', fontSize: 14, letterSpacing: 0.5 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.mint, borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10 },
  counterText: { color: colors.white, fontWeight: '800', fontSize: 14, minWidth: 14, textAlign: 'center' },
});
