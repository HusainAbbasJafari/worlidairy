import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAdmin, type AdminCustomer } from '@/admin/api';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Card, Loading, Muted, Screen } from '@/components/ui';
import { contactLabel, formatRupees, frequencyLabel } from '@/format';
import { colors, pastels } from '@/theme';

/** Below this, the balance is shown in coral: about one or two days of milk. */
const LOW_PAISE = 150_00;

function CustomerRow({ customer }: { customer: AdminCustomer }) {
  return (
    <Pressable onPress={() => router.push({ pathname: '/admin/customer/[id]', params: { id: customer.id } })}>
      <Card>
        <View style={styles.top}>
          <View style={styles.avatar}>
            <Text style={styles.initial}>{customer.name.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{customer.name}</Text>
            <Text style={styles.small}>{contactLabel(customer)}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.balance, customer.walletBalancePaise < LOW_PAISE && { color: colors.coral }]}>
              {formatRupees(customer.walletBalancePaise)}
            </Text>
            <Text style={styles.small}>wallet</Text>
          </View>
        </View>
        <Text style={styles.small} numberOfLines={1}>
          {customer.address || 'No address yet'}
        </Text>
        <View style={styles.tags}>
          <View style={[styles.tag, { backgroundColor: customer.rider ? pastels.sky : pastels.rose }]}>
            <Icon name="rider" size={14} />
            <Text style={styles.tagText}>{customer.rider ? `${customer.rider.name} · stop ${customer.routeOrder}` : 'No rider'}</Text>
          </View>
          {customer.subscriptions.length === 0 && (
            <View style={[styles.tag, { backgroundColor: pastels.lavender }]}>
              <Text style={styles.tagText}>No subscription</Text>
            </View>
          )}
          {customer.subscriptions.map((s) => (
            <View key={s.id} style={[styles.tag, { backgroundColor: s.pausedOnNext ? pastels.butter : pastels.mint }]}>
              <Text style={styles.tagText}>
                {s.product.name} {s.product.unit} × {s.quantity} · {frequencyLabel(s.frequency, s.weekdays)}
                {s.pausedOnNext ? ' · paused' : ''}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </Pressable>
  );
}

export default function AdminCustomers() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  // Search once typing pauses, not on every key.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, error, reload } = useAdmin<{ customers: AdminCustomer[] }>(`/admin/customers${search ? `?q=${encodeURIComponent(search)}` : ''}`);

  return (
    <Screen
      header={
        <Header title="Customers">
          <View style={styles.search}>
            <Icon name="search" size={20} color={colors.muted} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Name, phone, email or address"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Search customers"
            />
          </View>
        </Header>
      }
    >
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : data.customers.length === 0 ? (
        <Muted>No customer matches “{search}”.</Muted>
      ) : (
        <>
          <Muted>
            {data.customers.length} {data.customers.length === 1 ? 'customer' : 'customers'} · tap one to adjust the wallet or change the rider
          </Muted>
          {data.customers.map((c) => (
            <CustomerRow key={c.id} customer={c} />
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 16 },
  searchInput: { flex: 1, paddingVertical: 13, fontSize: 16, color: colors.ink },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 18, fontWeight: '800', color: colors.ink },
  name: { fontWeight: '800', color: colors.ink, fontSize: 16 },
  balance: { color: colors.ink, fontSize: 18, fontWeight: '800' },
  small: { color: colors.muted, fontSize: 13 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  tagText: { fontSize: 12, color: colors.ink, fontWeight: '600' },
});
