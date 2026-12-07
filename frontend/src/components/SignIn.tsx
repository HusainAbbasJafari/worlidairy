import { useState } from 'react';
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { api } from '@/api';
import { useAuth, type User } from '@/auth';
import { images } from '@/images';
import { colors } from '@/theme';

export function SignIn() {
  const { signIn } = useAuth();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (!codeSent) {
        await api('/auth/request-otp', { body: { phone } });
        setCodeSent(true);
      } else {
        await signIn(await api<{ token: string; user: User }>('/auth/verify-otp', { body: { phone, otp } }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const changeNumber = () => {
    setCodeSent(false);
    setOtp('');
    setError('');
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Image source={images.logo} style={styles.logo} resizeMode="contain" />
        <Text style={styles.tagline}>Pure A2 Milk, How Nature Intended</Text>
        <Image source={images.bannerFarmMorning} style={styles.banner} resizeMode="cover" />

        <Text style={styles.label}>{codeSent ? `Enter the code for ${phone}` : 'Mobile number'}</Text>
        {codeSent ? (
          <TextInput
            key="otp"
            style={styles.input}
            value={otp}
            onChangeText={setOtp}
            onSubmitEditing={submit}
            placeholder="6-digit code"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
          />
        ) : (
          <TextInput
            key="phone"
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            onSubmitEditing={submit}
            placeholder="10-digit mobile number"
            placeholderTextColor={colors.muted}
            keyboardType="phone-pad"
            maxLength={14}
          />
        )}
        {error !== '' && <Text style={styles.error}>{error}</Text>}

        <Pressable style={[styles.button, busy && styles.busy]} onPress={submit} disabled={busy}>
          <Text style={styles.buttonText}>{busy ? 'Please wait…' : codeSent ? 'Sign in' : 'Send code'}</Text>
        </Pressable>
        {codeSent && (
          <Pressable onPress={changeNumber}>
            <Text style={styles.link}>Change number</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  logo: { width: 180, height: 90, alignSelf: 'center' },
  tagline: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  banner: { width: '100%', height: 260, borderRadius: 16 },
  label: { color: colors.text, fontWeight: '600' },
  input: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 18, color: colors.text },
  error: { color: colors.danger },
  button: { backgroundColor: colors.navy, borderRadius: 12, padding: 16, alignItems: 'center' },
  busy: { opacity: 0.6 },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  link: { color: colors.navy, textAlign: 'center', padding: 8 },
});
