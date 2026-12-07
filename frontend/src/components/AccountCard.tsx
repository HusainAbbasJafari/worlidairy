import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api';
import { useAuth, type User } from '@/auth';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Card, Muted, Notice, Title } from '@/components/ui';
import { colors, pastels } from '@/theme';

type Detail = 'phone' | 'email' | 'password';

/** Formats a phone number for display, or says it is missing. */
export function phoneLabel(phone: string | null): string {
  return phone ? `+91 ${phone}` : 'No mobile number yet';
}

function Row({
  icon,
  tint,
  label,
  value,
  action,
  onPress,
}: {
  icon: IconName;
  tint: string;
  label: string;
  value: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue} numberOfLines={1}>
          {value}
        </Text>
      </View>
      {action && onPress && (
        <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${action} ${label.toLowerCase()}`}>
          <Text style={styles.action}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * The ways this account can sign in: mobile number, email (with an optional password) and Google.
 * A new number or email is confirmed with a code before it is saved. Every role uses it.
 */
export function AccountCard() {
  const { session, updateUser } = useAuth();
  const [editing, setEditing] = useState<Detail | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [value, setValue] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  if (!session) return null;
  const { user, token } = session;

  const open = (detail: Detail | null) => {
    setEditing(detail);
    setCodeSent(false);
    setValue('');
    setCode('');
    setMessage(null);
  };

  const attempt = async (action: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const done = await action();
      if (done) {
        open(null);
        setMessage({ ok: true, text: done });
      }
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    attempt(async () => {
      if (editing === 'phone') await api('/auth/request-otp', { body: { phone: value } });
      else await api('/auth/email/request-code', { body: { email: value } });
      setCodeSent(true);
      setCode('');
    });

  const confirm = () =>
    attempt(async () => {
      const result =
        editing === 'phone'
          ? await api<{ user: User }>('/me/phone', { token, body: { phone: value, otp: code } })
          : await api<{ user: User }>('/me/email', { token, body: { email: value, code } });
      await updateUser(result.user);
      return editing === 'phone' ? 'Mobile number saved. You can sign in with it now.' : 'Email saved. You can sign in with it now.';
    });

  const savePassword = () =>
    attempt(async () => {
      const result = await api<{ user: User }>('/me/password', { token, method: 'PUT', body: { password: value } });
      await updateUser(result.user);
      return 'Password saved. Sign in with your email and this password.';
    });

  const toggle = (detail: Detail) => () => open(editing === detail ? null : detail);
  const label = (detail: Detail, has: boolean) => (editing === detail ? 'Cancel' : has ? 'Change' : 'Add');

  return (
    <Card>
      <Title>Sign-in details</Title>
      <Muted>Any of these signs you in to this same account.</Muted>

      <Row icon="call" tint={pastels.sky} label="Mobile" value={phoneLabel(user.phone)} action={label('phone', Boolean(user.phone))} onPress={toggle('phone')} />
      <Row icon="mail" tint={pastels.peach} label="Email" value={user.email ?? 'No email yet'} action={label('email', Boolean(user.email))} onPress={toggle('email')} />
      <Row
        icon="key"
        tint={pastels.butter}
        label="Password"
        value={user.hasPassword ? 'Set, for signing in with your email' : user.email ? 'Not set' : 'Add an email first'}
        action={user.email ? (editing === 'password' ? 'Cancel' : user.hasPassword ? 'Change' : 'Set') : undefined}
        onPress={toggle('password')}
      />
      {user.hasGoogle && <Row icon="check" tint={pastels.mint} label="Google" value="Linked to this account" />}

      {(editing === 'phone' || editing === 'email') && (
        <View style={styles.form}>
          {codeSent ? (
            <>
              <Muted>We sent a 6-digit code to {editing === 'phone' ? `+91 ${value.replace(/\D/g, '').slice(-10)}` : value.trim()}.</Muted>
              <TextInput
                style={[styles.input, styles.code]}
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
                onSubmitEditing={confirm}
                placeholder="6-digit code"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
              />
              <Button title={busy ? 'Please wait…' : 'Confirm'} disabled={busy || code.length < 6} onPress={confirm} />
              <Pressable onPress={sendCode} hitSlop={6} style={{ alignSelf: 'center' }}>
                <Text style={styles.action}>Send it again</Text>
              </Pressable>
            </>
          ) : (
            <>
              {editing === 'phone' ? (
                <View style={styles.inputRow}>
                  <Text style={styles.prefix}>+91</Text>
                  <TextInput
                    style={styles.inputBare}
                    value={value}
                    onChangeText={setValue}
                    onSubmitEditing={sendCode}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={colors.muted}
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    maxLength={14}
                    autoFocus
                  />
                </View>
              ) : (
                <TextInput
                  style={styles.input}
                  value={value}
                  onChangeText={setValue}
                  onSubmitEditing={sendCode}
                  placeholder="you@example.com"
                  placeholderTextColor={colors.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  accessibilityLabel="Email address"
                  autoFocus
                />
              )}
              <Button title={busy ? 'Please wait…' : 'Send code'} disabled={busy || value.trim() === ''} onPress={sendCode} />
            </>
          )}
        </View>
      )}

      {editing === 'password' && (
        <View style={styles.form}>
          <Muted>At least 8 characters, with letters and numbers.</Muted>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={setValue}
            onSubmitEditing={savePassword}
            placeholder="New password"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoComplete="new-password"
            accessibilityLabel="New password"
            autoFocus
          />
          <Button title={busy ? 'Saving…' : 'Save password'} disabled={busy || value.length < 8} onPress={savePassword} />
        </View>
      )}

      {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontSize: 13, color: colors.muted },
  rowValue: { fontSize: 16, fontWeight: '700', color: colors.ink },
  action: { color: colors.coral, fontWeight: '700' },
  form: { gap: 10, paddingTop: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, overflow: 'hidden' },
  prefix: { paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, fontWeight: '700', color: colors.ink, backgroundColor: pastels.sky },
  inputBare: { flex: 1, padding: 14, fontSize: 16, color: colors.ink },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 16, color: colors.ink },
  code: { textAlign: 'center', letterSpacing: 8, fontSize: 22, fontWeight: '800' },
});
