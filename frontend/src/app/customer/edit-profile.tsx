import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api';
import { useAuth, type User } from '@/auth';
import { EditableAvatar } from '@/components/EditableAvatar';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Loading, Notice, Screen } from '@/components/ui';
import { useCustomerAction, useCustomerHome } from '@/customer/api';
import { flash } from '@/flash';
import { colors, pastels, shadow } from '@/theme';

function Detail({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <View style={styles.detailIcon}>
        <Icon name={icon} size={18} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  );
}

export default function EditProfile() {
  const { session, updateUser } = useAuth();
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [name, setName] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [focused, setFocused] = useState(false);

  if (!home || !session) return <Loading error={error} onRetry={reload} />;
  const savedName = home.profile.name === 'New Customer' ? '' : home.profile.name;
  const value = name ?? savedName;
  const { user } = session;

  const save = async () => {
    setMessage('');
    if (!value.trim()) return setMessage('Enter your name.');
    try {
      await run('/customer/profile', 'PUT', { name: value });
      // The name is also kept in the saved session, for the greeting on Home.
      const me = await api<{ user: User }>('/me', { token: session.token });
      await updateUser(me.user);
      flash.set('Profile saved.');
      router.canGoBack() ? router.back() : router.replace('/customer/profile');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen header={<Header title="Edit profile" back="/customer/profile" />}>
        <View style={styles.photo}>
          <EditableAvatar name={value} size={104} onError={setMessage} />
          <Text style={styles.photoHint}>Tap to change your photo</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Full name</Text>
          <TextInput
            value={value}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={colors.muted}
            maxLength={60}
            autoComplete="name"
            textContentType="name"
            accessibilityLabel="Full name"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[styles.input, focused && styles.inputFocused]}
          />
          <Text style={styles.hint}>Your rider sees this name on their route.</Text>
        </View>

        <View style={styles.card}>
          <Detail icon="call" label="Mobile number" value={user.phone ? `+91 ${user.phone}` : 'Not added yet'} />
          <Detail icon="mail" label="Email" value={user.email ?? 'Not added yet'} />
          <Pressable style={styles.link} onPress={() => router.push('/customer/account')} accessibilityRole="button">
            <Text style={styles.linkText}>Change in Login & security</Text>
            <Icon name="forward" size={16} color={colors.coral} />
          </Pressable>
        </View>

        {message ? <Notice tone="error">{message}</Notice> : null}
        <Button title={busy ? 'Saving…' : 'Save'} icon="check" disabled={busy || value.trim() === savedName} onPress={save} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  photoHint: { color: colors.muted, fontSize: 13 },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 16, gap: 10, ...shadow },
  label: { fontWeight: '700', color: colors.ink },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  inputFocused: { borderColor: colors.sunDeep, backgroundColor: colors.white },
  hint: { color: colors.muted, fontSize: 13 },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  detailIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: pastels.sky, alignItems: 'center', justifyContent: 'center' },
  detailLabel: { color: colors.muted, fontSize: 12 },
  detailValue: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start', marginTop: 4 },
  linkText: { color: colors.coral, fontWeight: '800' },
});
