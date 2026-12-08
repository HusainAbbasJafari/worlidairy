import Constants from 'expo-constants';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth';
import { EditableAvatar } from '@/components/EditableAvatar';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Loading, Notice, Screen } from '@/components/ui';
import { useCustomerHome } from '@/customer/api';
import { flash } from '@/flash';
import { contactLabel, formatRupees } from '@/format';
import { colors, pastels, shadow } from '@/theme';

/** One line of a menu: an icon, what it is, what it is set to now, and an arrow. */
function Row({ icon, tint, label, value, badge, href, last }: { icon: IconName; tint: string; label: string; value?: string; badge?: string; href: Href; last?: boolean }) {
  return (
    <Pressable
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.rowIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.rowTop}>
          <Text style={styles.rowLabel}>{label}</Text>
          {badge && <Text style={styles.badge}>{badge}</Text>}
        </View>
        {value ? (
          <Text style={styles.rowValue} numberOfLines={2}>
            {value}
          </Text>
        ) : null}
      </View>
      <Icon name="forward" size={20} color={colors.muted} />
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.groupTitle}>{title}</Text>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

function Stat({ icon, color, value, label, href }: { icon: IconName; color: string; value: string; label: string; href: Href }) {
  return (
    <Pressable style={styles.stat} onPress={() => router.push(href)} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <Icon name={icon} size={22} color={color} />
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}

export default function Profile() {
  const { session, signOut } = useAuth();
  const { home, error, reload } = useCustomerHome();
  const [photoError, setPhotoError] = useState('');
  const [saved, setSaved] = useState('');

  // "Address saved" and the like, left by the screen the customer came back from.
  useFocusEffect(useCallback(() => setSaved(flash.take()), []));

  if (!home || !session) return <Loading error={error} onRetry={reload} />;
  const { profile } = home;
  const name = profile.name === 'New Customer' ? '' : profile.name;
  const active = home.subscriptions.length;
  const offers = home.offers.length;

  return (
    <Screen
      header={
        <Header overlap={44}>
          <View style={styles.me}>
            <EditableAvatar name={name} size={72} onError={setPhotoError} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>
                {name || 'Add your name'}
              </Text>
              <Text style={styles.contact} numberOfLines={1}>
                {contactLabel(session.user)}
              </Text>
              <Pressable onPress={() => router.push('/customer/edit-profile')} style={styles.edit} hitSlop={8} accessibilityRole="button">
                <Text style={styles.editText}>Edit profile</Text>
                <Icon name="forward" size={16} color={colors.coral} />
              </Pressable>
            </View>
          </View>
        </Header>
      }
    >
      <View style={styles.stats}>
        <Stat icon="wallet" color={home.walletCoverage.low ? colors.coral : colors.mint} value={formatRupees(home.walletBalancePaise)} label="Wallet" href="/customer/wallet" />
        <View style={styles.statLine} />
        <Stat icon="flame" color={colors.coral} value={`${home.streak.days} ${home.streak.days === 1 ? 'day' : 'days'}`} label="Streak" href="/customer" />
        <View style={styles.statLine} />
        <Stat icon="sync" color={colors.sunDeep} value={String(active)} label={active === 1 ? 'Subscription' : 'Subscriptions'} href="/customer" />
      </View>

      {saved ? <Notice tone="success">{saved}</Notice> : null}
      {photoError ? <Notice tone="error">{photoError}</Notice> : null}
      {!profile.address && <Notice tone="warning">Add your delivery address so we can start your deliveries.</Notice>}

      <Group title="Delivery">
        <Row
          icon={profile.addressParts.label === 'Work' ? 'work' : 'home'}
          tint={pastels.peach}
          label={profile.address ? `${profile.addressParts.label} address` : 'Add delivery address'}
          value={profile.address || 'Flat, building, area and pincode'}
          badge={profile.pinned ? 'Pinned' : undefined}
          href="/customer/address"
        />
        <Row icon="info" tint={pastels.sky} label="Delivery instructions" value={profile.instructions || 'None yet: tell the rider where to leave it'} href="/customer/address" last />
      </Group>

      <Group title="Payments & rewards">
        <Row icon="wallet" tint={pastels.mint} label="Wallet & transactions" value={`${formatRupees(home.walletBalancePaise)} · ${coverage(home.walletCoverage.daysCovered)}`} href="/customer/wallet" />
        <Row icon="gift" tint={pastels.butter} label="Offers" value={offers ? `${offers} ${offers === 1 ? 'offer' : 'offers'} for you` : 'No offers right now'} href="/customer/wallet" />
        <Row icon="calendar" tint={pastels.lavender} label="Delivery calendar" value="Past and coming deliveries, skips and vacations" href="/customer/calendar" last />
      </Group>

      <Group title="Account">
        <Row icon="shield" tint={pastels.sky} label="Login & security" value="Mobile number, email, password and Google" href="/customer/account" />
        <Row icon="help" tint={pastels.rose} label="Help & FAQs" value="Cutoff times, wallet, skips and more" href="/customer/help" last />
      </Group>

      <Pressable style={({ pressed }) => [styles.signOut, pressed && styles.pressed]} onPress={signOut} accessibilityRole="button">
        <Icon name="logout" size={20} color={colors.danger} />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
      <Text style={styles.version}>Worli Dairy · version {Constants.expoConfig?.version ?? '1.0.0'}</Text>
    </Screen>
  );
}

const coverage = (days: number) => (days === 0 ? 'recharge to keep deliveries coming' : `covers ${days} delivery ${days === 1 ? 'day' : 'days'}`);

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 8 },
  name: { fontSize: 22, fontWeight: '900', color: colors.ink, letterSpacing: -0.3 },
  contact: { color: colors.ink, opacity: 0.7 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4, alignSelf: 'flex-start' },
  editText: { color: colors.coral, fontWeight: '800' },
  stats: { marginTop: -60, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: 22, paddingVertical: 14, ...shadow },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 6 },
  statValue: { fontSize: 17, fontWeight: '900', color: colors.ink, marginTop: 2 },
  statLabel: { fontSize: 12, color: colors.muted },
  statLine: { width: 1, height: 40, backgroundColor: colors.line },
  groupTitle: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 6, marginLeft: 4 },
  group: { backgroundColor: colors.white, borderRadius: 22, paddingHorizontal: 14, ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  pressed: { opacity: 0.6 },
  rowIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { fontSize: 16, fontWeight: '700', color: colors.ink },
  rowValue: { color: colors.muted, fontSize: 13, marginTop: 2 },
  badge: { fontSize: 11, fontWeight: '800', color: colors.mint, backgroundColor: pastels.mint, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: 'hidden' },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, borderRadius: 18, borderWidth: 1.5, borderColor: '#f3c8c0', backgroundColor: colors.white, marginTop: 6 },
  signOutText: { color: colors.danger, fontWeight: '800', fontSize: 16 },
  version: { textAlign: 'center', color: colors.muted, fontSize: 12, marginBottom: 80 },
});
