import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Header } from '@/components/Header';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Loading, Muted, Notice, Screen } from '@/components/ui';
import { useCustomerAction, useCustomerHome, type AddressParts } from '@/customer/api';
import { flash } from '@/flash';
import { colors, pastels, shadow } from '@/theme';

const labels: { label: AddressParts['label']; icon: IconName }[] = [
  { label: 'Home', icon: 'home' },
  { label: 'Work', icon: 'work' },
  { label: 'Other', icon: 'location' },
];

const presets = ['Ring the bell', 'Do not ring the bell', 'Leave at the door', 'Hang the bag on the gate', 'Hand to security'];

/** Same rule as the server: any Indian PIN code, 6 digits that never start with 0. */
const indianPincode = (p: string) => /^[1-9]\d{5}$/.test(p);

type Field = 'flat' | 'building' | 'area' | 'city' | 'state' | 'pincode';

/** What is wrong with each part, checked before saving. The server checks the same again. */
function problems(a: AddressParts): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {};
  if (!a.flat.trim()) out.flat = 'Enter your flat or house number.';
  if (a.building.trim().length < 2) out.building = 'Enter your building or society.';
  if (a.area.trim().length < 3) out.area = 'Enter your street and area.';
  if (a.city.trim().length < 2) out.city = 'Enter your city.';
  if (a.state.trim().length < 2) out.state = 'Enter your state.';
  if (!indianPincode(a.pincode)) out.pincode = 'Enter your 6-digit pincode.';
  return out;
}

/**
 * A best guess at the parts of an address saved as one line, before addresses had parts:
 * "Flat 102, Sea Breeze Towers, Worli, Mumbai 400018" gives flat, building, area and pincode.
 * The customer checks it before saving.
 */
function splitOldAddress(line: string, parts: AddressParts): AddressParts {
  const pincode = line.match(/\b(\d{6})\b/)?.[1] ?? '';
  const pieces = line
    .replace(/\b\d{6}\b/, '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && !/^mumbai$/i.test(p));
  // Every one-line address is from before the app delivered outside Mumbai.
  const place = /mumbai/i.test(line) ? { city: 'Mumbai', state: 'Maharashtra' } : {};
  if (pieces.length < 3) return { ...parts, ...place, area: pieces.join(', ').slice(0, 100), pincode };
  const [flat = '', building = '', ...rest] = pieces;
  return { ...parts, ...place, flat: flat.slice(0, 40), building: building.slice(0, 80), area: rest.join(', ').slice(0, 100), pincode };
}

function Input({ label, error, optional, ...props }: TextInputProps & { label: string; error?: string; optional?: boolean }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>
        {label}
        {optional && <Text style={styles.optional}> (optional)</Text>}
      </Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.muted}
        style={[styles.input, focused && styles.inputFocused, error ? styles.inputError : null]}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export default function Address() {
  const { home, error, reload } = useCustomerHome();
  const { run, busy } = useCustomerAction();
  const [form, setForm] = useState<AddressParts | null>(null);
  const [instructions, setInstructions] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [tried, setTried] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!home || form) return;
    const parts = home.profile.addressParts;
    const empty = !parts.flat && !parts.building && !parts.area;
    setForm(empty && home.profile.address ? splitOldAddress(home.profile.address, parts) : parts);
    setInstructions(home.profile.instructions);
  }, [home, form]);

  if (!home || !form) return <Loading error={error} onRetry={reload} />;
  const set = (key: keyof AddressParts) => (value: string) => setForm({ ...form, [key]: key === 'pincode' ? value.replace(/\D/g, '') : value });
  const wrong = tried ? problems(form) : {};
  const pinned = pin !== null || home.profile.pinned;

  const locate = async () => {
    setMessage(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Allow location access to pin your door for the rider.');
      const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const spot = { latitude: fix.coords.latitude, longitude: fix.coords.longitude };
      setPin(spot);
      // On a phone, fill in what is still blank from the map. The web has no lookup.
      if (Platform.OS !== 'web') {
        const [place] = await Location.reverseGeocodeAsync(spot).catch(() => []);
        if (place) {
          setForm((f) =>
            f && {
              ...f,
              area: f.area || [place.street, place.district].filter(Boolean).join(', ').slice(0, 100),
              city: f.city || (place.city ?? place.subregion ?? '').slice(0, 50),
              state: f.state || (place.region ?? '').slice(0, 50),
              pincode: f.pincode || (place.postalCode ?? '').replace(/\D/g, '').slice(0, 6),
            },
          );
        }
      }
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message || 'Your location could not be found. Try again outdoors.' });
    } finally {
      setLocating(false);
    }
  };

  const save = async () => {
    setTried(true);
    setMessage(null);
    if (Object.keys(problems(form)).length) return setMessage({ ok: false, text: 'Check the highlighted fields.' });
    try {
      await run('/customer/profile', 'PUT', { address: { ...form, ...(pin ?? {}) }, instructions });
      flash.set('Delivery address saved.');
      router.canGoBack() ? router.back() : router.replace('/customer/profile');
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <Screen header={<Header title={home.profile.address ? 'Delivery address' : 'Add delivery address'} back="/customer/profile" />}>
        <Pressable style={[styles.locate, pinned && styles.locateDone]} onPress={locate} disabled={locating} accessibilityRole="button">
          <View style={styles.locateIcon}>
            <Icon name={pinned ? 'check' : 'pin'} size={22} color={pinned ? colors.mint : colors.coral} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.locateTitle}>{locating ? 'Finding you…' : pinned ? 'Your door is pinned' : 'Use my current location'}</Text>
            <Text style={styles.locateText}>
              {pinned ? 'Riders get directions to this exact spot. Tap to pin again.' : 'Stand at your door: riders get directions to the exact spot.'}
            </Text>
          </View>
        </Pressable>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Save address as</Text>
          <View style={styles.labels}>
            {labels.map((l) => {
              const on = form.label === l.label;
              return (
                <Pressable key={l.label} onPress={() => setForm({ ...form, label: l.label })} style={[styles.labelChip, on && styles.labelChipOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Icon name={l.icon} size={18} color={on ? colors.ink : colors.muted} />
                  <Text style={[styles.labelText, on && styles.labelTextOn]}>{l.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Input label="Flat / house no." value={form.flat} onChangeText={set('flat')} placeholder="e.g. Flat 102, B wing" maxLength={40} error={wrong.flat} />
          <Input label="Building / society" value={form.building} onChangeText={set('building')} placeholder="e.g. Sea Breeze Towers" maxLength={80} error={wrong.building} />
          <Input label="Street & area" value={form.area} onChangeText={set('area')} placeholder="e.g. Worli Sea Face, Worli" maxLength={100} error={wrong.area} />
          <Input label="Landmark" optional value={form.landmark} onChangeText={set('landmark')} placeholder="e.g. Atria Mall" maxLength={60} />
          <View style={styles.pinRow}>
            <View style={{ flex: 1 }}>
              <Input label="City" value={form.city} onChangeText={set('city')} placeholder="e.g. Pune" maxLength={50} error={wrong.city} />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Pincode" value={form.pincode} onChangeText={set('pincode')} placeholder="6 digits" keyboardType="number-pad" maxLength={6} error={wrong.pincode} />
            </View>
          </View>
          <Input label="State" value={form.state} onChangeText={set('state')} placeholder="e.g. Maharashtra" maxLength={50} error={wrong.state} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delivery instructions</Text>
          <Muted>Riders come between 5 and 7 AM, often before you are awake.</Muted>
          <View style={styles.presets}>
            {presets.map((p) => {
              const on = instructions === p;
              return (
                <Pressable key={p} onPress={() => setInstructions(on ? '' : p)} style={[styles.preset, on && styles.presetOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  {on && <Icon name="check" size={16} color={colors.mint} />}
                  <Text style={[styles.presetText, on && styles.presetTextOn]}>{p}</Text>
                </Pressable>
              );
            })}
          </View>
          <Input label="Or write your own" optional value={instructions} onChangeText={setInstructions} placeholder="e.g. Leave with the watchman at Gate 2" maxLength={200} multiline />
        </View>

        {message && <Notice tone={message.ok ? 'success' : 'error'}>{message.text}</Notice>}
        <Button title={busy ? 'Saving…' : 'Save address'} icon="check" disabled={busy} onPress={save} />
        <View style={{ height: 24 }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  locate: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: pastels.peach, borderRadius: 22, padding: 16 },
  locateDone: { backgroundColor: pastels.mint },
  locateIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  locateTitle: { fontWeight: '800', color: colors.ink, fontSize: 16 },
  locateText: { color: colors.ink, opacity: 0.75, fontSize: 13, marginTop: 2 },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: 16, gap: 14, ...shadow },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  labels: { flexDirection: 'row', gap: 10 },
  labelChip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: colors.line },
  labelChipOn: { borderColor: colors.sunDeep, backgroundColor: pastels.butter },
  labelText: { fontWeight: '700', color: colors.muted },
  labelTextOn: { color: colors.ink },
  label: { fontWeight: '700', color: colors.ink, fontSize: 14 },
  optional: { fontWeight: '400', color: colors.muted },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.ink },
  inputFocused: { borderColor: colors.sunDeep, backgroundColor: colors.white },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: 13 },
  pinRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: colors.line },
  presetOn: { borderColor: colors.mint, backgroundColor: pastels.mint },
  presetText: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  presetTextOn: { fontWeight: '800' },
});
