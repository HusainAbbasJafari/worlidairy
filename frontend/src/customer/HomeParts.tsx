import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { formatDay, formatRupees } from '@/format';
import { colors, pastels, shadow } from '@/theme';
import type { CustomerOffer, Product } from './api';

/** A search field that opens the shop, where the search happens. */
export function SearchBar() {
  return (
    <Pressable style={styles.search} onPress={() => router.push('/customer/products')} accessibilityRole="search" accessibilityLabel="Search products">
      <Icon name="search" size={20} color={colors.coral} />
      <Text style={styles.searchText}>Search milk, paneer, ghee…</Text>
      <View style={styles.searchDivider} />
      <Icon name="shop" size={20} color={colors.muted} />
    </Pressable>
  );
}

/** A section title with an optional line under it and a "See all" link. */
export function SectionTitle({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}
      </View>
      {action && (
        <Pressable onPress={onAction} hitSlop={8} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action}</Text>
          <Icon name="forward" size={16} color={colors.coral} />
        </Pressable>
      )}
    </View>
  );
}

/** A row that scrolls sideways, edge to edge. */
export function Rail({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={[styles.railRow, { gap }]}>
      {children}
    </ScrollView>
  );
}

const couponLooks = {
  RECHARGE_BONUS: { tint: pastels.butter, edge: colors.sunDeep, icon: 'gift' as IconName },
  INTRO_PRICE: { tint: pastels.mint, edge: colors.mint, icon: 'tag' as IconName },
};

/** Offers as coupons: a bold headline, what to do, and a cut-out edge. Tapping goes where it is used. */
export function OfferRail({ offers, products }: { offers: CustomerOffer[]; products: Product[] }) {
  return (
    <Rail>
      {offers.map((o) => {
        const look = couponLooks[o.type];
        const product = products.find((p) => p.id === o.productId);
        const intro = o.type === 'INTRO_PRICE';
        const headline = intro ? `${formatRupees(o.valuePaise)} ${product?.name ?? 'milk'}` : `${formatRupees(o.valuePaise)} BONUS`;
        const detail = intro
          ? o.daysLeft > 0
            ? `${o.daysLeft} welcome days left`
            : `First ${o.days} days for new subscribers`
          : `On a recharge of ${formatRupees(o.minRechargePaise ?? 0)}+`;
        const go = () =>
          intro && product ? router.push({ pathname: '/customer/product/[id]', params: { id: product.id } }) : router.push('/customer/wallet');
        return (
          <Pressable key={o.id} onPress={go} style={[styles.coupon, { backgroundColor: look.tint }]} accessibilityLabel={o.name}>
            <View style={[styles.couponStrip, { backgroundColor: look.edge }]}>
              <Icon name={look.icon} size={20} color={colors.white} />
            </View>
            <View style={[styles.notch, styles.notchTop]} />
            <View style={[styles.notch, styles.notchBottom]} />
            <View style={styles.couponBody}>
              <Text style={styles.couponHeadline} numberOfLines={1}>
                {headline}
              </Text>
              <Text style={styles.couponDetail} numberOfLines={1}>
                {detail}
              </Text>
              <View style={styles.couponFoot}>
                <Text style={styles.couponName} numberOfLines={1}>
                  {o.name}
                </Text>
                <Text style={styles.couponDate}>till {formatDay(o.endDate)}</Text>
              </View>
            </View>
          </Pressable>
        );
      })}
    </Rail>
  );
}

const promises: { icon: IconName; title: string; text: string; tint: string }[] = [
  { icon: 'leaf', title: 'A2 from our farm', text: 'Desi cows, no antibiotics', tint: pastels.mint },
  { icon: 'sun', title: 'Before 7 AM', text: 'At your door every day', tint: pastels.butter },
  { icon: 'sync', title: 'Glass bottles', text: 'Collected, washed, reused', tint: pastels.sky },
  { icon: 'wallet', title: 'Pay on delivery', text: 'Charged only if delivered', tint: pastels.peach },
];

/** Why families choose the dairy. */
export function PromiseGrid() {
  return (
    <View style={styles.promiseGrid}>
      {promises.map((p) => (
        <View key={p.title} style={[styles.promise, { backgroundColor: p.tint }]}>
          <View style={styles.promiseIcon}>
            <Icon name={p.icon} size={20} color={colors.ink} />
          </View>
          <Text style={styles.promiseTitle}>{p.title}</Text>
          <Text style={styles.promiseText}>{p.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** A large, quiet sign-off at the end of the page. */
export function BrandFooter() {
  return (
    <View style={styles.footer}>
      <Text style={styles.footerBig}>Pure.{'\n'}Fresh.{'\n'}Every morning.</Text>
      <View style={styles.footerLine}>
        <Text style={styles.footerSmall}>Made with</Text>
        <Icon name="heart" size={14} color={colors.coral} />
        <Text style={styles.footerSmall}>in Mumbai · Worli Dairy</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 52,
    ...shadow,
  },
  searchText: { flex: 1, fontSize: 15, color: colors.muted },
  searchDivider: { width: 1, height: 24, backgroundColor: colors.line },
  sectionRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  sectionSubtitle: { color: colors.muted, fontSize: 13, marginTop: 2 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionActionText: { color: colors.coral, fontWeight: '800', fontSize: 14 },
  bleed: { marginHorizontal: -16 },
  railRow: { paddingHorizontal: 16, paddingVertical: 6 },
  coupon: { width: 250, height: 108, borderRadius: 18, flexDirection: 'row', overflow: 'hidden' },
  couponStrip: { width: 46, alignItems: 'center', justifyContent: 'center' },
  notch: { position: 'absolute', left: 37, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.page },
  notchTop: { top: -9 },
  notchBottom: { bottom: -9 },
  couponBody: { flex: 1, paddingVertical: 12, paddingHorizontal: 14, justifyContent: 'space-between' },
  couponHeadline: { fontSize: 20, fontWeight: '900', color: colors.ink, letterSpacing: -0.3 },
  couponDetail: { fontSize: 13, color: colors.ink, fontWeight: '600' },
  couponFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, borderTopWidth: 1, borderTopColor: 'rgba(27,34,64,0.12)', borderStyle: 'dashed', paddingTop: 6 },
  couponName: { flex: 1, fontSize: 11, color: colors.muted },
  couponDate: { fontSize: 11, color: colors.muted, fontWeight: '700' },
  promiseGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  promise: { flexBasis: '47%', flexGrow: 1, borderRadius: 20, padding: 14, gap: 4 },
  promiseIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  promiseTitle: { fontWeight: '800', color: colors.ink },
  promiseText: { fontSize: 12, color: colors.ink, opacity: 0.7 },
  footer: { paddingTop: 24, paddingBottom: 12, gap: 14 },
  footerBig: { fontSize: 44, lineHeight: 48, fontWeight: '900', color: '#c9d6e8', letterSpacing: -1 },
  footerLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  footerSmall: { color: colors.muted, fontSize: 13 },
});
