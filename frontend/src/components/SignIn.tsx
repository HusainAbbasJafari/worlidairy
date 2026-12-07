import { useState } from 'react';
import { Image, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api';
import { useAuth, type User } from '@/auth';
import { BannerSlider, type Slide } from '@/components/BannerSlider';
import { GoogleButton, googleAvailable } from '@/components/GoogleButton';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Card, Muted, Notice, Screen } from '@/components/ui';
import { images } from '@/images';
import { colors, pastels, shadow } from '@/theme';

type Method = 'phone' | 'email';
type Step = 'enter' | 'code' | 'password';
type SignedIn = { token: string; user: User };

const slides: Slide[] = [
  { image: images.bannerFarmMorning, tag: 'Farm fresh', title: 'Milked at dawn, delivered by 7', text: 'Desi A2 milk from our own farm.' },
  { image: images.bannerGlassBottles, tag: 'Zero plastic', title: 'In glass bottles, every day', text: 'We collect the empties on the next delivery.' },
  { image: images.bannerGhee, tag: 'Made slowly', title: 'Bilona ghee, curd and paneer', text: 'Add them to tomorrow’s order in one tap.' },
];

const promises: { icon: IconName; text: string; tint: string }[] = [
  { icon: 'sun', text: 'Delivered 5–7 AM', tint: pastels.butter },
  { icon: 'pause', text: 'Skip or pause any day', tint: pastels.sky },
  { icon: 'wallet', text: 'Pay from your wallet', tint: pastels.mint },
];

function Segment({ value, onChange }: { value: Method; onChange: (m: Method) => void }) {
  const options: { key: Method; label: string; icon: IconName }[] = [
    { key: 'phone', label: 'Mobile', icon: 'call' },
    { key: 'email', label: 'Email', icon: 'person' },
  ];
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable
          key={o.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.key }}
          onPress={() => onChange(o.key)}
          style={[styles.segmentItem, value === o.key && styles.segmentActive]}
        >
          <Icon name={o.icon} size={18} color={value === o.key ? colors.ink : colors.muted} />
          <Text style={[styles.segmentText, value === o.key && styles.segmentTextActive]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Link({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={{ alignSelf: 'center', padding: 4 }}>
      <Text style={styles.link}>{title}</Text>
    </Pressable>
  );
}

export function SignIn() {
  const { signIn } = useAuth();
  const [method, setMethod] = useState<Method>('phone');
  const [step, setStep] = useState<Step>('enter');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const go = (next: Step) => {
    setStep(next);
    setCode('');
    setError('');
  };

  const switchMethod = (next: Method) => {
    setMethod(next);
    go('enter');
  };

  const sendCode = () =>
    attempt(async () => {
      if (method === 'phone') await api('/auth/request-otp', { body: { phone } });
      else await api('/auth/email/request-code', { body: { email } });
      go('code');
    });

  const verifyCode = () =>
    attempt(async () => {
      const result =
        method === 'phone'
          ? await api<SignedIn>('/auth/verify-otp', { body: { phone, otp: code } })
          : await api<SignedIn>('/auth/email/verify', { body: { email, code } });
      await signIn(result);
    });

  const passwordSignIn = () => attempt(async () => signIn(await api<SignedIn>('/auth/password', { body: { email, password } })));

  const googleSignIn = (idToken: string) => attempt(async () => signIn(await api<SignedIn>('/auth/google', { body: { idToken } })));

  const sentTo = method === 'phone' ? `+91 ${phone.replace(/\D/g, '').slice(-10)}` : email.trim();

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen
        header={
          <Header overlap={64}>
            <View style={styles.brand}>
              <View style={styles.logoBadge}>
                <Image source={images.logo} style={styles.logo} resizeMode="contain" />
              </View>
              <Text style={styles.hello}>Fresh A2 milk,{'\n'}at your door by 7 AM</Text>
              <Text style={styles.tagline}>Pure A2 milk, how nature intended</Text>
            </View>
          </Header>
        }
      >
        <View style={styles.lift}>
          <BannerSlider slides={slides} height={210} />
        </View>

        <Card style={styles.form}>
          <Text style={styles.title}>{step === 'code' ? 'Enter your code' : 'Sign in or create an account'}</Text>
          {step === 'code' ? (
            <Muted>We sent a 6-digit code to {sentTo}.</Muted>
          ) : (
            <>
              <Muted>New here? Your account is made the first time you sign in.</Muted>
              <Segment value={method} onChange={switchMethod} />
            </>
          )}

          {step === 'enter' && method === 'phone' && (
            <View style={styles.inputRow}>
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                key="phone"
                style={styles.inputBare}
                value={phone}
                onChangeText={setPhone}
                onSubmitEditing={sendCode}
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.muted}
                keyboardType="phone-pad"
                autoComplete="tel"
                maxLength={14}
              />
            </View>
          )}

          {step !== 'code' && method === 'email' && (
            <TextInput
              key="email"
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={step === 'enter' ? sendCode : undefined}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              accessibilityLabel="Email address"
            />
          )}

          {step === 'password' && (
            <TextInput
              key="password"
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              onSubmitEditing={passwordSignIn}
              placeholder="Password"
              placeholderTextColor={colors.muted}
              secureTextEntry
              autoComplete="current-password"
              accessibilityLabel="Password"
            />
          )}

          {step === 'code' && (
            <TextInput
              key="code"
              style={[styles.input, styles.code]}
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
              onSubmitEditing={verifyCode}
              placeholder="6-digit code"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
            />
          )}

          {error !== '' && <Notice tone="error">{error}</Notice>}

          {step === 'enter' && <Button title={busy ? 'Please wait…' : method === 'phone' ? 'Send code' : 'Email me a code'} disabled={busy} onPress={sendCode} />}
          {step === 'code' && <Button title={busy ? 'Please wait…' : 'Sign in'} disabled={busy || code.length < 6} onPress={verifyCode} />}
          {step === 'password' && <Button title={busy ? 'Please wait…' : 'Sign in'} disabled={busy} onPress={passwordSignIn} />}

          {step === 'enter' && method === 'email' && <Link title="Sign in with a password instead" onPress={() => go('password')} />}
          {step === 'password' && <Link title="Forgot your password? Email me a code" onPress={sendCode} />}
          {step === 'code' && (
            <View style={styles.links}>
              <Link title={method === 'phone' ? 'Change number' : 'Change email'} onPress={() => go('enter')} />
              <Link title="Send it again" onPress={sendCode} />
            </View>
          )}

          {googleAvailable && step !== 'code' && (
            <>
              <View style={styles.or}>
                <View style={styles.orLine} />
                <Text style={styles.orText}>or</Text>
                <View style={styles.orLine} />
              </View>
              <GoogleButton onToken={googleSignIn} onError={setError} />
            </>
          )}
        </Card>

        <View style={styles.promises}>
          {promises.map((p) => (
            <View key={p.text} style={[styles.promise, { backgroundColor: p.tint }]}>
              <Icon name={p.icon} size={20} />
              <Text style={styles.promiseText}>{p.text}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.test}>Test mode: every code is 123456. No real SMS or email is sent.</Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: 6, paddingTop: 4 },
  logoBadge: { backgroundColor: colors.white, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 18, ...shadow },
  logo: { width: 130, height: 52 },
  hello: { fontSize: 26, fontWeight: '800', color: colors.ink, textAlign: 'center', lineHeight: 32, marginTop: 6 },
  tagline: { color: colors.ink, opacity: 0.7, textAlign: 'center' },
  lift: { marginTop: -64 },
  form: { gap: 12 },
  title: { fontSize: 20, fontWeight: '800', color: colors.ink },
  segment: { flexDirection: 'row', backgroundColor: colors.page, borderRadius: 999, padding: 4, borderWidth: 1.5, borderColor: colors.line },
  segmentItem: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingVertical: 10 },
  segmentActive: { backgroundColor: colors.sun },
  segmentText: { color: colors.muted, fontWeight: '600' },
  segmentTextActive: { color: colors.ink, fontWeight: '800' },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, overflow: 'hidden' },
  prefix: { paddingHorizontal: 14, paddingVertical: 14, fontSize: 18, fontWeight: '700', color: colors.ink, backgroundColor: pastels.sky },
  inputBare: { flex: 1, padding: 14, fontSize: 18, color: colors.ink },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 18, color: colors.ink },
  code: { textAlign: 'center', letterSpacing: 8, fontSize: 24, fontWeight: '800' },
  link: { color: colors.coral, fontWeight: '700' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: colors.line },
  orText: { color: colors.muted },
  promises: { flexDirection: 'row', gap: 8 },
  promise: { flex: 1, borderRadius: 18, padding: 12, alignItems: 'center', gap: 6 },
  promiseText: { fontSize: 12, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  test: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
