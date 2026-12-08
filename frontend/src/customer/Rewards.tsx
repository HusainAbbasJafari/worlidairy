import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ui';
import { formatDay, formatRupees } from '@/format';
import { colors, pastels } from '@/theme';
import type { CustomerOffer, Product, Streak } from './api';

/** The delivery streak, the next milestone and the badges. Every number here comes from the server. */
export function StreakCard({ streak }: { streak: Streak }) {
  const { days, next } = streak;
  const previous = [...streak.badges].reverse().find((b) => b.days <= days)?.days ?? 0;
  const progress = next ? (days - previous) / (next.days - previous) : 1;

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <View style={styles.flame}>
          <Icon name="flame" size={28} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.count}>{days === 1 ? '1 day' : `${days} days`}</Text>
          <Text style={styles.label}>
            {days === 0 ? 'Your delivery streak starts with your next delivery' : `Delivery streak since ${formatDay(streak.since!)}`}
          </Text>
        </View>
      </View>

      {next && (
        <View style={{ gap: 6 }}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(4, Math.round(progress * 100))}%` }]} />
          </View>
          <Text style={styles.next}>
            {`${next.days - days} more ${next.days - days === 1 ? 'day' : 'days'} to `}
            <Text style={styles.bold}>{next.badge}</Text>
            {` · ${formatRupees(next.rewardPaise)} into your wallet`}
          </Text>
        </View>
      )}

      <View style={styles.badges}>
        {streak.badges.map((b) => {
          const earned = b.earnedAt !== null;
          return (
            <View key={b.days} style={styles.badge} accessibilityLabel={`${b.badge}, ${b.days} days, ${earned ? 'earned' : 'not earned yet'}`}>
              <View style={[styles.medal, { backgroundColor: earned ? colors.sun : colors.line }]}>
                <Icon name="medal" size={22} color={earned ? colors.ink : colors.muted} />
              </View>
              <Text style={[styles.badgeName, !earned && styles.locked]}>{b.badge}</Text>
              <Text style={styles.badgeDays}>{earned ? `+${formatRupees(b.rewardPaise)} earned` : `${b.days} days`}</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.rule}>Skips and vacations pause your streak; they never break it. A missed payment does.</Text>
    </Card>
  );
}

/** Offers this customer can still use. Tapping one goes where it is used. */
export function OffersList({ offers, products }: { offers: CustomerOffer[]; products: Product[] }) {
  if (offers.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      {offers.map((o) => {
        const product = products.find((p) => p.id === o.productId);
        const intro = o.type === 'INTRO_PRICE';
        const text = intro
          ? o.daysLeft > 0
            ? `${o.daysLeft} of ${o.days} days left. One ${product?.unit ?? ''} ${product?.name ?? 'pack'} a day at ${formatRupees(o.valuePaise)}.`
            : `Subscribe to ${product ? `${product.name} ${product.unit}` : 'it'} and pay ${formatRupees(o.valuePaise)} for one a day, for your first ${o.days} delivery days.`
          : `Recharge ${formatRupees(o.minRechargePaise ?? 0)} or more and get ${formatRupees(o.valuePaise)} extra. Till ${formatDay(o.endDate)}.`;
        const go = () =>
          intro && product ? router.push({ pathname: '/customer/product/[id]', params: { id: product.id } }) : router.push('/customer/wallet');
        return (
          <Pressable key={o.id} style={[styles.offer, { backgroundColor: intro ? pastels.mint : pastels.butter }]} onPress={go}>
            <View style={[styles.offerIcon, { backgroundColor: intro ? colors.mint : colors.sun }]}>
              <Icon name={intro ? 'tag' : 'gift'} size={20} color={intro ? colors.white : colors.ink} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.offerTitle}>{o.name}</Text>
              <Text style={styles.offerText}>{text}</Text>
            </View>
            <Icon name="forward" size={20} color={colors.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: pastels.peach, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flame: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: 26, fontWeight: '800', color: colors.ink },
  label: { color: colors.ink, opacity: 0.75 },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.white, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.coral },
  next: { color: colors.ink, fontSize: 13 },
  bold: { fontWeight: '800' },
  badges: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  badge: { flex: 1, alignItems: 'center', gap: 4, backgroundColor: colors.white, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 4 },
  medal: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badgeName: { fontSize: 12, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  locked: { color: colors.muted },
  badgeDays: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  rule: { fontSize: 12, color: colors.ink, opacity: 0.7 },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14 },
  offerIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  offerTitle: { fontWeight: '800', color: colors.ink },
  offerText: { color: colors.ink, opacity: 0.8, fontSize: 13, lineHeight: 18 },
});
