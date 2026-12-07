import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, Loading, Muted, Notice, Screen, Title } from '@/components/ui';
import { useCustomerAction, useCustomerHome } from '@/customer/api';
import { flash } from '@/flash';
import { colors } from '@/theme';

const presets = ['Ring the bell', 'Do not ring the bell', 'Leave at the door', 'Hang the bag on the gate', 'Hand to security'];

export default function Profile() {
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [instructions, setInstructions] = useState('');
  const [message, setMessage] = useState('');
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

  const save = async () => {
    try {
      await run('/customer/profile', 'PUT', { name, address, instructions });
      flash.set('Delivery details saved.');
      router.back();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen>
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

        {message !== '' && <Notice tone="error">{message}</Notice>}
        <Button title={busy ? 'Saving…' : 'Save'} disabled={busy} onPress={save} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '600', color: colors.text },
  input: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 16, color: colors.text },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
