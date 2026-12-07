import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAdmin, useAdminSend, type Riders, type RouteStop } from '@/admin/api';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Button, Card, Chip, Loading, Muted, Notice, Screen, SectionHeader, Title } from '@/components/ui';
import { contactLabel } from '@/format';
import { colors, pastels } from '@/theme';

function MoveButton({ icon, label, disabled, onPress }: { icon: 'up' | 'down'; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.move, disabled && { opacity: 0.3 }]} hitSlop={4}>
      <Icon name={icon} size={20} />
    </Pressable>
  );
}

export default function AdminRiders() {
  const { data, error, reload } = useAdmin<Riders>('/admin/riders');
  const { send, busy } = useAdminSend();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!data) return <Loading error={error} onRetry={reload} />;

  const run = async (action: () => Promise<unknown>, success?: string) => {
    try {
      await action();
      setMessage(success ? { ok: true, text: success } : null);
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    await reload();
  };

  const addRider = () =>
    run(async () => {
      await send('/admin/riders', 'POST', { name, phone });
      setName('');
      setPhone('');
    }, `${name.trim()} can now sign in with ${phone.trim()} and the usual code.`);

  const move = (riderId: string, customers: RouteStop[], from: number, to: number) => {
    const order = customers.map((c) => c.id);
    [order[from], order[to]] = [order[to]!, order[from]!];
    return run(() => send(`/admin/riders/${riderId}/order`, 'PUT', { customerIds: order }));
  };

  const assign = (customer: RouteStop, riderId: string, riderName: string) =>
    run(() => send(`/admin/customers/${customer.id}/rider`, 'PUT', { riderId }), `${customer.name} is now the last stop on ${riderName}’s route.`);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen header={<Header title="Riders and routes" />}>
        {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}

        {data.unassigned.length > 0 && (
          <>
            <SectionHeader title={`No rider (${data.unassigned.length})`} />
            <Notice tone="warning">These customers are on no route, so nobody delivers their orders. Put each one on a route.</Notice>
            {data.unassigned.map((c) => (
              <Card key={c.id}>
                <Text style={styles.name}>{c.name}</Text>
                <Text style={styles.small}>
                  {contactLabel(c)} · {c.address || 'no address yet'}
                </Text>
                <View style={styles.wrap}>
                  {data.riders.map((r) => (
                    <Chip key={r.id} label={`Add to ${r.name}`} onPress={() => !busy && assign(c, r.id, r.name)} />
                  ))}
                </View>
              </Card>
            ))}
          </>
        )}

        {data.riders.map((rider) => (
          <View key={rider.id} style={{ gap: 10 }}>
            <SectionHeader title={rider.name} />
            <Card style={{ gap: 0, paddingVertical: 4 }}>
              <View style={styles.riderTop}>
                <View style={styles.avatar}>
                  <Icon name="rider" size={20} />
                </View>
                <Text style={[styles.small, { flex: 1 }]}>
                  +91 {rider.phone} · {rider.customers.length} {rider.customers.length === 1 ? 'stop' : 'stops'} in this order
                </Text>
              </View>
              {rider.customers.length === 0 && <Muted>No customers on this route yet.</Muted>}
              {rider.customers.map((c, i) => (
                <View key={c.id} style={[styles.stop, styles.line]}>
                  <Text style={styles.number}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{c.name}</Text>
                    <Text style={styles.small} numberOfLines={1}>
                      {c.address}
                    </Text>
                  </View>
                  <MoveButton icon="up" label={`Move ${c.name} up`} disabled={busy || i === 0} onPress={() => move(rider.id, rider.customers, i, i - 1)} />
                  <MoveButton
                    icon="down"
                    label={`Move ${c.name} down`}
                    disabled={busy || i === rider.customers.length - 1}
                    onPress={() => move(rider.id, rider.customers, i, i + 1)}
                  />
                </View>
              ))}
            </Card>
          </View>
        ))}
        <Muted>Moving a stop also reorders today’s and tomorrow’s stops that are not delivered yet. To move a customer to another rider, open them in Customers.</Muted>

        <SectionHeader title="Add a rider" />
        <Card>
          <Title>New rider</Title>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={colors.muted} />
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="10-digit mobile number"
            placeholderTextColor={colors.muted}
            keyboardType="phone-pad"
            maxLength={14}
          />
          <Muted>They sign in to the rider app with this number and the OTP.</Muted>
          <Button title={busy ? 'Saving…' : 'Add rider'} icon="plus" disabled={busy || name.trim().length < 2 || phone.trim().length < 10} onPress={addRider} />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  name: { fontWeight: '700', color: colors.ink },
  small: { color: colors.muted, fontSize: 13 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  riderTop: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: pastels.sky, alignItems: 'center', justifyContent: 'center' },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
  number: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.sun, textAlign: 'center', lineHeight: 26, fontWeight: '800', color: colors.ink, overflow: 'hidden' },
  move: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 16, color: colors.ink },
});
