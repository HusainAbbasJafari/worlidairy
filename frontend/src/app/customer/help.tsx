import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Loading, Screen } from '@/components/ui';
import { useCustomerHome } from '@/customer/api';
import { formatClock } from '@/format';
import { colors, shadow } from '@/theme';

/** Answers to what customers ask most, in the app's own rules. Tap a question to open it. */
export default function Help() {
  const { home, error, reload } = useCustomerHome();
  const [open, setOpen] = useState<number | null>(0);
  if (!home) return <Loading error={error} onRetry={reload} />;
  const cutoff = formatClock(home.cutoffTime);

  const faqs = [
    {
      q: 'When does my milk arrive?',
      a: 'Every morning between 5 and 7 AM. Add delivery instructions on your address so the rider knows where to leave it.',
    },
    {
      q: 'Until when can I change tomorrow’s order?',
      a: `Until ${cutoff} the evening before. After that tomorrow is packed and locked, and changes apply from the day after.`,
    },
    {
      q: 'How do I pay?',
      a: 'Recharge your wallet with UPI, a card or net banking. Each delivery is charged from the wallet only once it is delivered. If the balance is too low, that morning’s delivery is not made: keep a few days’ worth in the wallet.',
    },
    {
      q: 'Going away for a few days?',
      a: 'Open a subscription from Home and pause it for the dates you are away. Paused days are not charged, and they do not break your streak.',
    },
    {
      q: 'What is a streak?',
      a: 'Each delivery in a row adds a day. Reach 7, 30 and 90 days for wallet rewards. A missed delivery because of a low balance, or a refused one, starts it again.',
    },
    {
      q: 'Something went wrong with a delivery',
      a: 'The Calendar shows every delivery and why one was not made. You are never charged for a delivery that did not reach you.',
    },
  ];

  return (
    <Screen header={<Header title="Help & FAQs" back="/customer/profile" />}>
      <View style={styles.list}>
        {faqs.map((f, i) => {
          const isOpen = open === i;
          return (
            <Pressable
              key={f.q}
              onPress={() => setOpen(isOpen ? null : i)}
              style={[styles.item, i < faqs.length - 1 && styles.line]}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
            >
              <View style={styles.qRow}>
                <Text style={styles.q}>{f.q}</Text>
                <Icon name={isOpen ? 'up' : 'down'} size={22} color={colors.muted} />
              </View>
              {isOpen && <Text style={styles.a}>{f.a}</Text>}
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.white, borderRadius: 22, paddingHorizontal: 16, ...shadow },
  item: { paddingVertical: 16, gap: 8 },
  line: { borderBottomWidth: 1, borderBottomColor: colors.line },
  qRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  q: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  a: { color: colors.ink, opacity: 0.8, lineHeight: 21 },
});
