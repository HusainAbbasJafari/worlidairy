import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAdmin, useAdminSend, type AdminCustomer, type Riders } from '@/admin/api';
import { Header } from '@/components/Header';
import { Button, Card, Chip, Loading, Muted, Notice, Price, Screen, SectionHeader, Title } from '@/components/ui';
import type { WalletTxn } from '@/customer/wallet';
import { contactLabel, formatDateTimeIst, formatDay, formatNote, formatRupees, frequencyLabel } from '@/format';
import { colors } from '@/theme';

const reasons = ['Refund: spoilt milk', 'Refund: missed delivery', 'Cash received at the door', 'Goodwill credit', 'Correction of an earlier entry'];

export default function AdminCustomer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const customer = useAdmin<{ customer: AdminCustomer; nextEditableDate: string }>(`/admin/customers/${id}`);
  const history = useAdmin<{ transactions: WalletTxn[] }>(`/admin/customers/${id}/transactions`);
  const riders = useAdmin<Riders>('/admin/riders');
  const { send, busy } = useAdminSend();

  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  // One id per filled-in form: a double tap or a retry of the same form is applied once.
  const [requestId, setRequestId] = useState(() => Crypto.randomUUID());
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [riderMessage, setRiderMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!customer.data) return <Loading error={customer.error} onRetry={customer.reload} />;
  const c = customer.data.customer;
  const rupees = Number(amount) || 0;
  const canSubmit = rupees > 0 && reason.trim().length >= 5 && !busy;

  const adjust = async () => {
    try {
      const paise = Math.round(rupees * 100) * (direction === 'credit' ? 1 : -1);
      const result = await send<{ balancePaise: number; duplicate: boolean }>(`/admin/customers/${c.id}/wallet`, 'POST', {
        amountPaise: paise,
        reason: reason.trim(),
        requestId,
      });
      setMessage({ ok: true, text: `${direction === 'credit' ? 'Credited' : 'Debited'} ${formatRupees(Math.abs(paise))}. New balance ${formatRupees(result.balancePaise)}.` });
      setAmount('');
      setReason('');
      setRequestId(Crypto.randomUUID());
      await Promise.all([customer.reload(), history.reload()]);
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  };

  const assign = async (riderId: string | null) => {
    try {
      await send(`/admin/customers/${c.id}/rider`, 'PUT', { riderId });
      setRiderMessage({ ok: true, text: riderId ? 'Added to the end of the route. Stops already locked moved too.' : 'Removed from the route.' });
      await customer.reload();
    } catch (e) {
      setRiderMessage({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen
        header={
          <Header title={c.name} back="/admin/customers">
            <View style={styles.summary}>
              <Text style={styles.small}>{contactLabel(c)}</Text>
              <Text style={styles.address}>{c.address || 'No address yet'}</Text>
              {c.instructions ? <Text style={styles.small}>“{c.instructions}”</Text> : null}
              <Price paise={c.walletBalancePaise} size={30} />
            </View>
          </Header>
        }
      >
        <SectionHeader title="Subscriptions" />
        <Card>
          {c.subscriptions.length === 0 ? (
            <Muted>No subscription.</Muted>
          ) : (
            c.subscriptions.map((s) => (
              <View key={s.id} style={styles.sub}>
                <Text style={styles.subName}>
                  {s.product.name} {s.product.unit} × {s.quantity}
                </Text>
                <Text style={styles.small}>
                  {frequencyLabel(s.frequency, s.weekdays)} · from {formatDay(s.startDate)} · {formatRupees(s.product.pricePaise * s.quantity)} a delivery
                  {s.pausedOnNext ? ` · paused on ${formatDay(customer.data!.nextEditableDate)}` : ''}
                </Text>
              </View>
            ))
          )}
        </Card>

        <SectionHeader title="Rider" />
        <Card>
          <Muted>{c.rider ? `On ${c.rider.name}’s route, stop ${c.routeOrder}.` : 'No rider yet: this customer’s orders reach nobody.'}</Muted>
          <View style={styles.wrap}>
            {riders.data?.riders.map((r) => (
              <Chip key={r.id} label={r.name} selected={c.rider?.id === r.id} onPress={() => !busy && c.rider?.id !== r.id && assign(r.id)} />
            ))}
            <Chip label="No rider" selected={!c.rider} onPress={() => !busy && c.rider && assign(null)} />
          </View>
          {riderMessage && <Notice tone={riderMessage.ok ? 'success' : 'error'}>{riderMessage.text}</Notice>}
        </Card>

        <SectionHeader title="Adjust wallet" />
        <Card>
          <View style={styles.wrap}>
            <Chip label="Credit (+)" selected={direction === 'credit'} onPress={() => setDirection('credit')} />
            <Chip label="Debit (−)" selected={direction === 'debit'} onPress={() => setDirection('debit')} />
          </View>
          <View style={styles.amountRow}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              style={styles.amountInput}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, '').slice(0, 8))}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Amount in rupees"
            />
          </View>
          <Title>Reason</Title>
          <Muted>Required. The customer sees it on their wallet statement.</Muted>
          <View style={styles.wrap}>
            {reasons.map((r) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder="Or write the reason"
            placeholderTextColor={colors.muted}
            maxLength={120}
            accessibilityLabel="Reason"
          />
          {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}
          <Button
            title={busy ? 'Saving…' : `${direction === 'credit' ? 'Credit' : 'Debit'} ${formatRupees(Math.round(rupees * 100))}`}
            variant={direction === 'debit' ? 'danger' : 'primary'}
            disabled={!canSubmit}
            onPress={adjust}
          />
        </Card>

        <SectionHeader title="Wallet history" />
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {!history.data ? (
            <Muted>Loading…</Muted>
          ) : history.data.transactions.length === 0 ? (
            <Muted>No wallet lines yet.</Muted>
          ) : (
            history.data.transactions.map((t, i) => (
              <View key={t.id} style={[styles.txn, i > 0 && styles.line]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.subName}>{formatNote(t.note)}</Text>
                  <Text style={styles.small}>{formatDateTimeIst(t.createdAt)}</Text>
                </View>
                <Text style={[styles.subName, { color: t.amountPaise > 0 ? colors.mint : colors.ink }]}>
                  {t.amountPaise > 0 ? '+' : '−'}
                  {formatRupees(Math.abs(t.amountPaise))}
                </Text>
              </View>
            ))
          )}
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  summary: { alignItems: 'center', gap: 4 },
  address: { color: colors.ink, textAlign: 'center' },
  small: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  sub: { gap: 2 },
  subName: { fontWeight: '700', color: colors.ink },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.page, borderRadius: 16, borderWidth: 1.5, borderColor: colors.line, paddingHorizontal: 14 },
  rupee: { fontSize: 22, fontWeight: '800', color: colors.ink },
  amountInput: { flex: 1, fontSize: 22, fontWeight: '800', color: colors.ink, paddingVertical: 12 },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 16, color: colors.ink },
  txn: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: 1, borderTopColor: colors.line },
});
