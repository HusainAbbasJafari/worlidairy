import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAdmin, useAdminSend } from '@/admin/api';
import { useAuth } from '@/auth';
import { AccountCard } from '@/components/AccountCard';
import { Header } from '@/components/Header';
import { Button, Card, Loading, Muted, Notice, Screen, Title } from '@/components/ui';
import { formatClock } from '@/format';
import { colors } from '@/theme';

interface Settings {
  cutoffTime: string;
  lockoutTime: string;
}

function TimeField({ label, help, value, onChange }: { label: string; help: string; value: string; onChange: (v: string) => void }) {
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChange}
          placeholder="HH:mm"
          placeholderTextColor={colors.muted}
          maxLength={5}
          accessibilityLabel={label}
        />
        <Text style={styles.preview}>{valid ? `${formatClock(value)} IST` : '24-hour time, e.g. 20:00'}</Text>
      </View>
      <Muted>{help}</Muted>
    </View>
  );
}

export default function AdminSettings() {
  const { signOut } = useAuth();
  const { data, error, reload } = useAdmin<Settings>('/admin/settings');
  const { send, busy } = useAdminSend();
  const [form, setForm] = useState<Settings | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (data && !form) setForm(data);
  }, [data, form]);
  if (!form) return <Loading error={error} onRetry={reload} />;

  const save = async () => {
    try {
      const saved = await send<Settings>('/admin/settings', 'PUT', form);
      setForm(saved);
      setMessage({ ok: true, text: `Saved. Orders now lock at ${formatClock(saved.cutoffTime)} and riders are locked out at ${formatClock(saved.lockoutTime)}.` });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen header={<Header title="Settings" back="/admin" />}>
        <Card>
          <Title>Daily times</Title>
          <TimeField
            label="Order cutoff"
            help="Orders for the next day lock at this time the night before. The demand sheet is final from then, and customer changes apply a day later."
            value={form.cutoffTime}
            onChange={(cutoffTime) => setForm({ ...form, cutoffTime })}
          />
          <TimeField
            label="Rider lockout"
            help="From this time on the delivery day, riders can no longer mark a stop Delivered, and open stops become Not delivered (missed window) with no charge."
            value={form.lockoutTime}
            onChange={(lockoutTime) => setForm({ ...form, lockoutTime })}
          />
        </Card>
        <Notice tone="info">Both times are India time (IST) and are checked on the server, whatever the time zone of a phone.</Notice>
        {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}
        <Button title={busy ? 'Saving…' : 'Save times'} disabled={busy} onPress={save} />
        <AccountCard />
        <Button title="Sign out" icon="logout" variant="secondary" onPress={signOut} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: {
    width: 110,
    backgroundColor: colors.page,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    fontSize: 20,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
  },
  preview: { flex: 1, color: colors.muted },
});
