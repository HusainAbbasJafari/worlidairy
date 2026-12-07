import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/auth';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Card, Chip, Loading, Muted, Notice, Price, Screen, SectionHeader, Title } from '@/components/ui';
import { startRecharge, useWallet, type WalletTxn, type WalletTxnType } from '@/customer/wallet';
import { formatDateTimeIst, formatDay, formatRupees } from '@/format';
import { colors, pastels } from '@/theme';

const presets = [200, 500, 1000, 2000];

const kinds: Record<WalletTxnType, { label: string; icon: IconName; tint: string }> = {
  RECHARGE: { label: 'Recharge', icon: 'wallet', tint: pastels.mint },
  DELIVERY: { label: 'Delivery', icon: 'truck', tint: pastels.sky },
  OFFER_BONUS: { label: 'Offer bonus', icon: 'star', tint: pastels.butter },
  REWARD: { label: 'Reward', icon: 'star', tint: pastels.butter },
  ADMIN_ADJUSTMENT: { label: 'Adjustment', icon: 'edit', tint: pastels.lavender },
  REFUND: { label: 'Refund', icon: 'sync', tint: pastels.peach },
};

export default function WalletScreen() {
  const { session } = useAuth();
  const { wallet, error, reload } = useWallet();
  // Set when the checkout page sends the customer back (on the web, by redirect).
  const { status } = useLocalSearchParams<{ status?: string }>();
  const [amount, setAmount] = useState('500');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!wallet) return <Loading error={error} onRetry={reload} />;

  const rupees = Number(amount) || 0;
  const min = wallet.minRechargePaise / 100;
  const max = wallet.maxRechargePaise / 100;
  const valid = Number.isInteger(rupees) && rupees >= min && rupees <= max;
  const shown = message ?? (status === 'paid' ? { ok: true, text: 'Payment received. Your wallet is topped up.' } : null);

  const pay = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await startRecharge(session!.token, rupees * 100);
      if (result === 'paid') setMessage({ ok: true, text: 'Payment received. Your wallet is topped up.' });
      else if (result === 'closed') setMessage({ ok: false, text: 'The payment was not completed. No money was added.' });
      await reload();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const { coverage } = wallet;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen
        header={
          <Header title="Wallet" back="/customer/profile">
            <View style={styles.balance}>
              <Text style={styles.balanceLabel}>Balance</Text>
              <Price paise={wallet.balancePaise} size={40} />
              {!coverage.low && coverage.daysCovered > 0 && (
                <Text style={styles.covers}>
                  {coverage.runsOutOn
                    ? `Pays for your next ${coverage.daysCovered} delivery days`
                    : 'Pays for every delivery in the next 30 days'}
                </Text>
              )}
            </View>
          </Header>
        }
      >
        {coverage.low && (
          <Notice tone="warning">
            {coverage.daysCovered === 0
              ? `Your balance does not cover your next delivery on ${formatDay(coverage.runsOutOn!)}.`
              : `Your balance covers only ${coverage.daysCovered} more delivery day. It runs out on ${formatDay(coverage.runsOutOn!)}.`}{' '}
            Orders the wallet cannot pay for are not sent out, so recharge now.
          </Notice>
        )}
        {shown && <Notice tone={shown.ok ? 'success' : 'error'}>{shown.text}</Notice>}

        <Card>
          <Title>Add money</Title>
          <View style={styles.wrap}>
            {presets.map((p) => (
              <Chip key={p} label={formatRupees(p * 100)} selected={rupees === p} onPress={() => setAmount(String(p))} />
            ))}
          </View>
          <View style={styles.amountRow}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              style={styles.amountInput}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^0-9]/g, '').slice(0, 5))}
              keyboardType="number-pad"
              accessibilityLabel="Amount in rupees"
            />
          </View>
          {!valid && <Muted>{`Enter an amount from ₹${min} to ${formatRupees(max * 100)}.`}</Muted>}
          <Button
            title={busy ? 'Opening Razorpay…' : `Pay ${formatRupees(rupees * 100)}`}
            icon="lock"
            disabled={busy || !valid}
            onPress={pay}
          />
          <Muted>Razorpay test mode: no real money is taken. Pay by card 4111 1111 1111 1111 (any future expiry and CVV) or UPI ID success@razorpay.</Muted>
        </Card>

        <SectionHeader title="History" />
        {wallet.transactions.length === 0 ? (
          <Card>
            <Muted>No payments yet. Recharges, deliveries, offers and refunds will show here.</Muted>
          </Card>
        ) : (
          <Card style={{ gap: 0, paddingVertical: 6 }}>
            {wallet.transactions.map((t, i) => (
              <TxnRow key={t.id} txn={t} last={i === wallet.transactions.length - 1} />
            ))}
          </Card>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function TxnRow({ txn, last }: { txn: WalletTxn; last: boolean }) {
  const kind = kinds[txn.type];
  const credit = txn.amountPaise > 0;
  return (
    <View style={[styles.row, !last && styles.rowLine]}>
      <View style={[styles.rowIcon, { backgroundColor: kind.tint }]}>
        <Icon name={kind.icon} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{kind.label}</Text>
        <Text style={styles.rowNote} numberOfLines={2}>
          {txn.note} · {formatDateTimeIst(txn.createdAt)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[styles.amount, { color: credit ? colors.mint : colors.ink }]}>
          {credit ? '+' : '−'}
          {formatRupees(Math.abs(txn.amountPaise))}
        </Text>
        <Text style={styles.rowNote}>Bal {formatRupees(txn.balanceAfterPaise)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  balance: { alignItems: 'center', gap: 2, paddingVertical: 4 },
  balanceLabel: { color: colors.ink, opacity: 0.7, fontWeight: '600' },
  covers: { color: colors.ink, opacity: 0.75, marginTop: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.page, borderRadius: 16, borderWidth: 1.5, borderColor: colors.line, paddingHorizontal: 14 },
  rupee: { fontSize: 22, fontWeight: '800', color: colors.ink },
  amountInput: { flex: 1, fontSize: 22, fontWeight: '800', color: colors.ink, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontWeight: '700', color: colors.ink },
  rowNote: { color: colors.muted, fontSize: 13 },
  amount: { fontWeight: '800', fontSize: 16 },
});
