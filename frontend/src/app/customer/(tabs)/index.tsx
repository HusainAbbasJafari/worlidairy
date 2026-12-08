import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth';
import { BannerSlider, type Slide } from '@/components/BannerSlider';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Card, Loading, Muted, Notice, Price, ProductImage, Screen, SectionHeader, type Tone } from '@/components/ui';
import { useCustomerAction, useCustomerHome, useExtras, useProducts, type OrderLine, type Product, type Subscription } from '@/customer/api';
import { families, familyOf, type Family } from '@/customer/catalog';
import { ProductCard } from '@/customer/ProductCard';
import { OffersList, StreakCard } from '@/customer/Rewards';
import { flash } from '@/flash';
import { formatClock, formatDay, formatRupees, frequencyLabel } from '@/format';
import { images } from '@/images';
import { colors, pastels, shadow } from '@/theme';

export default function CustomerHome() {
  const { session } = useAuth();
  const { home, error, reload } = useCustomerHome();
  const catalogue = useProducts();
  const extras = useExtras(home, reload);
  const { run, busy } = useCustomerAction();
  const [notice, setNotice] = useState<{ tone: Tone; text: string } | null>(null);

  useFocusEffect(
    useCallback(() => {
      // Show a message left by the previous screen, and drop any older one.
      const text = flash.take();
      setNotice(text ? { tone: 'success', text } : null);
    }, []),
  );

  if (!home || !catalogue.products) {
    return <Loading error={error || catalogue.error} onRetry={() => (reload(), catalogue.reload())} />;
  }

  const products = catalogue.products;
  // New sign-ups have this placeholder name until they fill in their details.
  const isNew = home.profile.name === 'New Customer';
  const day = home.firstEditableDate;
  const tomorrowLocked = day !== home.tomorrow;
  const cutoff = formatClock(home.cutoffTime);
  const subscribedIds = new Set(home.subscriptions.map((s) => s.product.id));
  // Favourites first, then the rest of what the customer does not get yet.
  const favourites = new Set(home.favouriteIds);
  const suggestions = products
    .filter((p) => !subscribedIds.has(p.id))
    .sort((a, b) => Number(favourites.has(b.id)) - Number(favourites.has(a.id)));
  const openProduct = (product: Product) => router.push({ pathname: '/customer/product/[id]', params: { id: product.id } });

  const act = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      setNotice({ tone: 'success', text: success });
      await reload();
    } catch (e) {
      setNotice({ tone: 'error', text: (e as Error).message });
    }
  };

  const skip = (sub: Subscription) =>
    act(
      () => run(`/customer/subscriptions/${sub.id}/pauses`, 'POST', { fromDate: day, toDate: day }),
      `${sub.product.name} skipped on ${formatDay(day)}. You won't be charged for it.`,
    );

  const undoSkip = (sub: Subscription, pauseId: string) =>
    act(() => run(`/customer/pauses/${pauseId}`, 'DELETE'), `${sub.product.name} will be delivered on ${formatDay(day)}.`);

  const firstSub = home.subscriptions[0];
  const ghee = products.find((p) => p.imageUrl === 'ghee');
  const slides: Slide[] = [
    {
      image: images.bannerFarmMorning,
      tag: 'Every morning',
      title: firstSub ? 'Going away? Pause any dates' : 'Start your daily milk',
      text: firstSub ? 'No charge for paused days.' : 'Fresh A2 milk at your door by 7 AM.',
      onPress: () => router.push(firstSub ? { pathname: '/customer/subscription', params: { id: firstSub.id } } : '/customer/products'),
    },
    {
      image: images.bannerGhee,
      tag: 'Made slowly',
      title: 'Bilona ghee, churned by hand',
      text: `Add a jar to ${formatDay(day)}.`,
      onPress: () => (ghee ? openProduct(ghee) : router.push('/customer/products')),
    },
    {
      image: images.bannerGlassBottles,
      tag: 'Zero plastic',
      title: 'Glass bottles, collected daily',
      text: 'Leave the empties out for your rider.',
      onPress: () => router.push('/customer/products'),
    },
  ];
  const banners: { title: string; text: string; tint: string; image: string; href: Href }[] = [
    {
      title: 'Going away?',
      text: 'Pause deliveries for any dates. No charge while paused.',
      tint: pastels.butter,
      image: 'milk',
      href: firstSub ? { pathname: '/customer/subscription', params: { id: firstSub.id } } : '/customer/products',
    },
    { title: 'Every drop, tracked', text: 'See past and upcoming deliveries.', tint: pastels.mint, image: 'curd', href: '/customer/calendar' },
    {
      title: 'Treat yourself',
      text: `Add ghee or paneer to ${formatDay(day)}.`,
      tint: pastels.peach,
      image: 'ghee',
      href: '/customer/products',
    },
  ];

  return (
    <Screen
      header={
        <Header overlap={58}>
          <View style={styles.topRow}>
            <Pressable style={{ flex: 1 }} onPress={() => router.push('/customer/profile')}>
              <Text style={styles.deliverTo}>Deliver to</Text>
              <View style={styles.address}>
                <Icon name="location" size={16} color={colors.coral} />
                <Text style={styles.addressText} numberOfLines={1}>
                  {home.profile.address || 'Add your address'}
                </Text>
              </View>
            </Pressable>
            <Pressable style={styles.wallet} onPress={() => router.push('/customer/wallet')} accessibilityLabel="Wallet">
              <Icon name="wallet" size={18} color={home.walletCoverage.low ? colors.coral : colors.mint} />
              <Price paise={home.walletBalancePaise} size={16} />
            </Pressable>
          </View>
          <View>
            <Text style={styles.hello}>{isNew ? 'Welcome!' : `Hello, ${home.profile.name.split(' ')[0]}`}</Text>
            <Text style={styles.tagline}>Fresh A2 milk at your door, 5–7 AM</Text>
          </View>
        </Header>
      }
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categories} contentContainerStyle={styles.categoryRow}>
        {(Object.keys(families) as Family[]).map((f) => {
          const first = products.find((p) => p.imageUrl === f);
          if (!first) return null;
          return (
            <Pressable key={f} style={styles.category} onPress={() => openProduct(first)}>
              <View style={[styles.categoryCircle, { borderColor: families[f].tint }]}>
                <ProductImage name={f} size={56} round />
              </View>
              <Text style={styles.categoryLabel}>{families[f].label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <BannerSlider slides={slides} height={170} />

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {(home.subscriptions.length > 0 || home.streak.days > 0) && <StreakCard streak={home.streak} />}

      <View style={[styles.cutoff, { backgroundColor: tomorrowLocked ? pastels.butter : pastels.sky }]}>
        <Icon name={tomorrowLocked ? 'lock' : 'clock'} size={18} color={tomorrowLocked ? '#b07d00' : '#2b7bd6'} />
        <Text style={styles.cutoffText}>
          {tomorrowLocked ? (
            <>
              Tomorrow's order locked at {cutoff}. Changes now apply from <Text style={styles.bold}>{formatDay(day)}</Text>.
            </>
          ) : (
            <>
              Change tomorrow's order until <Text style={styles.bold}>{cutoff} tonight</Text>.
            </>
          )}
        </Text>
      </View>

      {!home.profile.address && (
        <Card>
          <Text style={styles.cardTitle}>Add your delivery address</Text>
          <Muted>We need it before your first delivery.</Muted>
          <Button title="Add address" icon="location" onPress={() => router.push('/customer/profile')} />
        </Card>
      )}

      {session && !session.user.phone && (
        <Card>
          <Text style={styles.cardTitle}>Add your mobile number</Text>
          <Muted>Your rider calls it if they cannot find your door. We need it before your first order.</Muted>
          <Button title="Add number" icon="call" onPress={() => router.push('/customer/profile')} />
        </Card>
      )}

      {home.offers.length > 0 && (
        <>
          <SectionHeader title="Offers for you" />
          <OffersList offers={home.offers} products={products} />
        </>
      )}

      <OrderCard
        title={`Tomorrow, ${formatDay(home.tomorrow)}`}
        badge={tomorrowLocked ? { icon: 'lock', text: 'Locked' } : { icon: 'clock', text: `Until ${cutoff}` }}
        lines={home.tomorrowOrder}
        discountPaise={home.tomorrowStop?.reason === 'LOW_BALANCE' ? 0 : (home.tomorrowStop?.discountPaise ?? 0)}
      />
      {home.tomorrowStop?.reason === 'LOW_BALANCE' && (
        <Notice tone="error">
          Tomorrow's order was not sent out: your wallet balance did not cover it when orders locked at {cutoff}. Recharge to get
          deliveries again.
        </Notice>
      )}
      {home.walletCoverage.low && home.tomorrowStop?.reason !== 'LOW_BALANCE' && (
        <Notice tone="warning">
          {home.walletCoverage.daysCovered === 0
            ? `Your balance does not cover your next delivery on ${formatDay(home.walletCoverage.runsOutOn!)}.`
            : 'Your balance covers only 1 more delivery day.'}{' '}
          Orders the wallet cannot pay for are not sent out.
        </Notice>
      )}
      {home.walletCoverage.low && <Button title="Recharge wallet" icon="wallet" onPress={() => router.push('/customer/wallet')} />}
      {tomorrowLocked && (
        <OrderCard title={formatDay(day)} badge={{ icon: 'edit', text: 'Can change' }} lines={home.editableOrder} />
      )}

      <SectionHeader title="My subscriptions" action="+ Add" onAction={() => router.push('/customer/products')} />
      {home.subscriptions.length === 0 && (
        <Card>
          <Muted>You have no subscription yet. Pick a product to get it fresh every morning.</Muted>
          <Button title="Start a subscription" icon="shop" onPress={() => router.push('/customer/products')} />
        </Card>
      )}
      {home.subscriptions.map((sub) => {
        const skipPause = sub.pauses.find((p) => p.fromDate === day && p.toDate === day);
        const vacation = sub.pauses.find((p) => p !== skipPause);
        return (
          <Card key={sub.id}>
            <Pressable style={styles.row} onPress={() => router.push({ pathname: '/customer/subscription', params: { id: sub.id } })}>
              <View style={[styles.thumb, { backgroundColor: familyOf(sub.product).tint }]}>
                <ProductImage name={sub.product.imageUrl} size={48} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.product}>
                  {sub.product.name} {sub.product.unit}
                </Text>
                <Muted>
                  {sub.quantity} × {frequencyLabel(sub.frequency, sub.weekdays)}
                </Muted>
                {sub.startDate > home.tomorrow && <Text style={styles.note}>Starts {formatDay(sub.startDate)}</Text>}
                {vacation && (
                  <Text style={styles.note}>
                    Paused {formatDay(vacation.fromDate)} – {formatDay(vacation.toDate)}
                  </Text>
                )}
              </View>
              <Price paise={sub.product.pricePaise * sub.quantity} size={18} />
              <Icon name="forward" size={20} color={colors.muted} />
            </Pressable>
            {skipPause ? (
              <View style={styles.row}>
                <Text style={[styles.note, { flex: 1 }]}>Skipped on {formatDay(day)}</Text>
                <Button small variant="secondary" title="Undo" disabled={busy} onPress={() => undoSkip(sub, skipPause.id)} />
              </View>
            ) : (
              sub.quantityOnFirstEditable > 0 && (
                <Button small variant="secondary" icon="pause" title={`Skip ${formatDay(day)}`} disabled={busy} onPress={() => skip(sub)} />
              )
            )}
          </Card>
        );
      })}

      {suggestions.length > 0 && (
        <>
          <SectionHeader title="You might need" action="See all" onAction={() => router.push('/customer/products')} />
          <Muted>Tap + to add one to {formatDay(day)}.</Muted>
          {extras.error !== '' && <Notice tone="error">{extras.error}</Notice>}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.cardRow}>
            {suggestions.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                width={156}
                favourite={favourites.has(product.id)}
                extra={extras.quantityOf(product.id)}
                onExtra={(q) => extras.setQuantity(product.id, q)}
              />
            ))}
          </ScrollView>
        </>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.cardRow}>
        {banners.map((b) => (
          <Pressable key={b.title} style={[styles.banner, { backgroundColor: b.tint }]} onPress={() => router.push(b.href)}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.bannerTitle}>{b.title}</Text>
              <Text style={styles.bannerText}>{b.text}</Text>
            </View>
            <ProductImage name={b.image} size={72} />
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}

function OrderCard({
  title,
  badge,
  lines,
  discountPaise = 0,
}: {
  title: string;
  badge: { icon: IconName; text: string };
  lines: OrderLine[];
  /** Taken off by an offer when the order locked. */
  discountPaise?: number;
}) {
  const total = lines.reduce((sum, l) => sum + l.quantity * l.product.pricePaise, 0) - discountPaise;
  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.truck}>
          <Icon name="truck" size={20} />
        </View>
        <Text style={[styles.cardTitle, { flex: 1 }]}>{title}</Text>
        <View style={styles.badge}>
          <Icon name={badge.icon} size={14} color={colors.ink} />
          <Text style={styles.badgeText}>{badge.text}</Text>
        </View>
      </View>
      {lines.length === 0 ? (
        <Muted>No delivery</Muted>
      ) : (
        <>
          {lines.map((line) => (
            <View key={line.productId} style={styles.row}>
              <ProductImage name={line.product.imageUrl} size={40} />
              <Text style={styles.lineText}>
                {line.product.name} {line.product.unit}
              </Text>
              <Text style={styles.bold}>× {line.quantity}</Text>
            </View>
          ))}
          {discountPaise > 0 && (
            <View style={styles.row}>
              <Icon name="tag" size={18} color={colors.mint} />
              <Text style={[styles.lineText, styles.saving]}>Welcome offer</Text>
              <Text style={styles.saving}>−{formatRupees(discountPaise)}</Text>
            </View>
          )}
          <View style={styles.total}>
            <Muted>Charged only if delivered</Muted>
            <Price paise={total} size={18} />
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  deliverTo: { color: colors.muted, fontSize: 12 },
  address: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addressText: { flexShrink: 1, color: colors.ink, fontWeight: '700' },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, ...shadow },
  hello: { fontSize: 28, fontWeight: '800', color: colors.ink },
  tagline: { color: colors.ink, opacity: 0.7 },
  categories: { marginTop: -66, marginHorizontal: -16 },
  categoryRow: { paddingHorizontal: 16, gap: 14 },
  category: { alignItems: 'center', gap: 6 },
  categoryCircle: { width: 64, height: 64, borderRadius: 32, borderWidth: 4, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', ...shadow },
  categoryLabel: { fontSize: 12, fontWeight: '700', color: colors.ink },
  cutoff: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  cutoffText: { flex: 1, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  truck: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: pastels.sky, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  lineText: { flex: 1, color: colors.ink },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  thumb: { borderRadius: 16, padding: 6 },
  product: { fontSize: 16, fontWeight: '700', color: colors.ink },
  note: { color: colors.coral, fontWeight: '600' },
  bold: { fontWeight: '800', color: colors.ink },
  saving: { color: colors.mint, fontWeight: '800' },
  bleed: { marginHorizontal: -16 },
  cardRow: { paddingHorizontal: 16, paddingVertical: 6, gap: 12 },
  banner: { width: 270, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bannerTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  bannerText: { color: colors.ink, opacity: 0.75, fontSize: 13, lineHeight: 18 },
});
