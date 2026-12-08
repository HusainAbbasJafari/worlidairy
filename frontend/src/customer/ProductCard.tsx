import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Price, ProductImage, Stepper } from '@/components/ui';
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
    <Pressable
      onPress={open}
      style={({ pressed }) => [styles.card, width ? { width } : styles.grow, pressed && styles.pressed]}
    >
      <View style={[styles.imageWrap, { backgroundColor: family.tint }]}>
        <ProductImage name={product.imageUrl} size={92} />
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
      </View>
      <Text style={styles.name} numberOfLines={2}>
        {product.name}
      </Text>
      <View style={styles.meta}>
        <Text style={styles.unit}>{product.unit}</Text>
        {product.rating?.average != null && (
          <View style={styles.rating}>
            <Icon name="star" size={12} color={colors.sunDeep} />
            <Text style={styles.ratingText}>{product.rating.average.toFixed(1)}</Text>
          </View>
        )}
      </View>
      <Price paise={product.pricePaise} size={20} />
      {extra === 0 ? (
        <Pressable accessibilityLabel={`Add ${product.name} once`} style={styles.add} onPress={() => (onOpen ? onOpen(product) : onExtra(1))}>
          <Icon name="plus" size={20} />
        </Pressable>
      ) : (
        <View style={styles.stepper}>
          <Stepper value={extra} min={0} onChange={onExtra} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 10, gap: 3, ...shadow },
  grow: { flex: 1 },
  pressed: { opacity: 0.9 },
  imageWrap: { borderRadius: 16, alignItems: 'center', paddingVertical: 10, marginBottom: 6 },
  tag: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  tagText: { fontSize: 10, fontWeight: '700', color: colors.ink },
  heart: { position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  ratingText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  name: { fontSize: 14, fontWeight: '700', color: colors.ink, minHeight: 36 },
  unit: { fontSize: 12, color: colors.muted },
  add: { marginTop: 8, height: 40, borderRadius: 999, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center' },
  stepper: { marginTop: 8, alignItems: 'center' },
});
