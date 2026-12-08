import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { offerStatus, offerSummary, useAdmin, useAdminSend, type AdminOffer } from '@/admin/api';
import { StatTile } from '@/admin/components';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Card, IconButton, Loading, Muted, Notice, Screen } from '@/components/ui';
import { formatDay, formatRupees } from '@/format';
import { colors, pastels } from '@/theme';

export default function AdminOffers() {
  const { data, error, reload } = useAdmin<{ offers: AdminOffer[] }>('/admin/offers');
  const { send, busy } = useAdminSend();
  const [message, setMessage] = useState('');
  if (!data) return <Loading error={error} onRetry={reload} />;

  const toggle = async (offer: AdminOffer) => {
    try {
      await send(`/admin/offers/${offer.id}`, 'PUT', { active: !offer.active });
      setMessage('');
    } catch (e) {
      setMessage((e as Error).message);
    }
    await reload();
  };

  const totals = data.offers.reduce(
    (t, o) => ({ uses: t.uses + o.uses, discount: t.discount + o.totalDiscountPaise, running: t.running + Number(offerStatus(o).running) }),
    { uses: 0, discount: 0, running: 0 },
  );

  return (
    <Screen
      header={
        <Header
          title="Offers"
          back="/admin/products"
          right={<IconButton icon="plus" label="Add offer" tint={colors.sun} onPress={() => router.push('/admin/offer')} />}
        />
      }
    >
      {message ? <Notice tone="error">{message}</Notice> : null}
      <View style={styles.tiles}>
        <StatTile label="Running" value={totals.running} tint={pastels.mint} />
        <StatTile label="Uses" value={totals.uses} tint={pastels.sky} />
        <StatTile label="Discount given" value={formatRupees(totals.discount)} tint={pastels.butter} />
      </View>
      <Muted>
        Tap an offer to edit or reschedule it. Switching one off stops it at once; only a bonus a customer was shown before paying is
        still paid.
      </Muted>
      {data.offers.length === 0 && (
        <Card>
          <Muted>No offers yet. Add one with the + button.</Muted>
        </Card>
      )}
      {data.offers.map((o) => {
        const status = offerStatus(o);
        return (
          <Pressable key={o.id} onPress={() => router.push({ pathname: '/admin/offer', params: { id: o.id } })}>
            <Card style={!status.running && { opacity: 0.75 }}>
              <View style={styles.row}>
                <View style={[styles.icon, { backgroundColor: o.type === 'INTRO_PRICE' ? pastels.mint : pastels.butter }]}>
                  <Icon name={o.type === 'INTRO_PRICE' ? 'tag' : 'gift'} size={22} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{o.name}</Text>
                  <Text style={styles.small}>{offerSummary(o)}</Text>
                </View>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: o.active }}
                  accessibilityLabel={`${o.name} switched on`}
                  disabled={busy}
                  onPress={() => toggle(o)}
                  style={[styles.toggle, { backgroundColor: status.running ? pastels.mint : o.active ? pastels.sky : pastels.rose }]}
                >
                  <Text style={styles.toggleText}>{status.label}</Text>
                </Pressable>
              </View>
              <Text style={styles.small}>
                {`${formatDay(o.startDate)} – ${formatDay(o.endDate)} · ${o.usageLimit === 1 ? 'once' : `up to ${o.usageLimit} times`} per customer${
                  o.newCustomersOnly ? ' · new customers only' : ''
                }`}
              </Text>
              <View style={styles.stats}>
                <Text style={styles.stat}>
                  <Text style={styles.bold}>{o.customersUsed}</Text> {o.customersUsed === 1 ? 'customer' : 'customers'}
                </Text>
                <Text style={styles.stat}>
                  <Text style={styles.bold}>{o.uses}</Text> {o.uses === 1 ? 'use' : 'uses'}
                </Text>
                <Text style={styles.stat}>
                  <Text style={styles.bold}>{formatRupees(o.totalDiscountPaise)}</Text> given
                </Text>
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  name: { fontWeight: '800', color: colors.ink },
  small: { color: colors.muted, fontSize: 13 },
  toggle: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 12 },
  toggleText: { fontWeight: '700', color: colors.ink, fontSize: 13 },
  stats: { flexDirection: 'row', gap: 14, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  stat: { color: colors.ink, fontSize: 13 },
  bold: { fontWeight: '800' },
});
