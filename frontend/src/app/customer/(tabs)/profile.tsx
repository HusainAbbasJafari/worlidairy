import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '@/auth';
import { AccountCard, phoneLabel } from '@/components/AccountCard';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Button, Card, Chip, Loading, Muted, Notice, Price, Screen, Title } from '@/components/ui';
import { useCustomerAction, useCustomerHome } from '@/customer/api';
import { colors, pastels, shadow } from '@/theme';

const presets = ['Ring the bell', 'Do not ring the bell', 'Leave at the door', 'Hang the bag on the gate', 'Hand to security'];

export default function Profile() {
  const { session, signOut } = useAuth();
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [instructions, setInstructions] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    if (home && !filled) {
      setName(home.profile.name === 'New Customer' ? '' : home.profile.name);
      setAddress(home.profile.address);
      setInstructions(home.profile.instructions);
      setFilled(true);
    }
  }, [home, filled]);

  if (!home) return <Loading error={error} onRetry={reload} />;
  const savedName = home.profile.name === 'New Customer' ? '' : home.profile.name;

  const save = async () => {
    try {
      await run('/customer/profile', 'PUT', { name, address, instructions });
      setMessage({ ok: true, text: 'Delivery details saved.' });
      await reload();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen
        header={
          <Header title="Profile">
            <View style={styles.me}>
              <View style={styles.avatar}>
                <Text style={styles.initial}>{(savedName || '?').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{savedName || 'Welcome!'}</Text>
                <Text style={styles.phone}>{session?.user.email && !session.user.phone ? session.user.email : phoneLabel(session?.user.phone ?? null)}</Text>
              </View>
            </View>
          </Header>
        }
      >
        <Pressable style={styles.wallet} onPress={() => router.push('/customer/wallet')} accessibilityRole="button">
          <View style={styles.walletIcon}>
            <Icon name="wallet" size={24} color={colors.mint} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.walletLabel}>Wallet balance</Text>
            <Price paise={home.walletBalancePaise} size={26} />
          </View>
          <Text style={styles.walletLink}>Recharge & history</Text>
          <Icon name="forward" size={20} />
        </Pressable>

        <Card>
          <Title>Delivery details</Title>
          <Text style={styles.label}>Your name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={colors.muted} />

          <Text style={styles.label}>Delivery address</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={address}
            onChangeText={setAddress}
            placeholder="Flat, building, street, area"
            placeholderTextColor={colors.muted}
            multiline
          />

          <Title>Delivery instructions</Title>
          <Muted>Our riders come between 5 and 7 AM, often before you are awake.</Muted>
          <View style={styles.wrap}>
            {presets.map((preset) => (
              <Chip key={preset} label={preset} selected={instructions === preset} onPress={() => setInstructions(preset)} />
            ))}
          </View>
          <TextInput
            style={styles.input}
            value={instructions}
            onChangeText={setInstructions}
            placeholder="Or write your own"
            placeholderTextColor={colors.muted}
            maxLength={200}
          />
        </Card>

        {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}
        <Button title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} />
        <AccountCard />
        <Button title="Sign out" icon="logout" variant="secondary" onPress={signOut} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.sun, alignItems: 'center', justifyContent: 'center', ...shadow },
  initial: { fontSize: 26, fontWeight: '800', color: colors.ink },
  name: { fontSize: 22, fontWeight: '800', color: colors.ink },
  phone: { color: colors.ink, opacity: 0.7 },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: pastels.mint, borderRadius: 22, padding: 16 },
  walletIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  walletLabel: { color: colors.ink, opacity: 0.75 },
  walletLink: { color: colors.ink, fontWeight: '700' },
  label: { fontWeight: '700', color: colors.ink, marginTop: 4 },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 16, color: colors.ink },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
