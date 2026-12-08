import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { istToday, offerSummary, useAdmin, useAdminSend, type AdminOffer, type AdminProduct } from '@/admin/api';
import { Header } from '@/components/Header';
import { Button, Card, Chip, Loading, Muted, Notice, Screen, Title } from '@/components/ui';
import { addDays } from '@/format';
import { colors } from '@/theme';

type OfferType = AdminOffer['type'];

interface Form {
  name: string;
  type: OfferType;
  value: string;
  minRecharge: string;
  productId: string | null;
  days: string;
  newCustomersOnly: boolean;
  startDate: string;
  endDate: string;
  usageLimit: string;
  active: boolean;
}

const blank = (): Form => ({
  name: '',
  type: 'RECHARGE_BONUS',
  value: '',
  minRecharge: '',
  productId: null,
  days: '7',
  newCustomersOnly: false,
  startDate: istToday(),
  endDate: addDays(istToday(), 30),
  usageLimit: '1',
  active: true,
});

const rupees = (paise: number | null) => (paise === null ? '' : String(paise / 100));
const paise = (text: string) => Math.round(Number(text || 0) * 100);
const digits = (text: string) => text.replace(/[^0-9]/g, '');
const decimal = (text: string) => text.replace(/[^0-9.]/g, '');

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

/** Add an offer (no id) or edit, reschedule or switch off one. Every rule is checked again on the server. */
export default function AdminOfferForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const offers = useAdmin<{ offers: AdminOffer[] }>('/admin/offers');
  const catalogue = useAdmin<{ products: AdminProduct[] }>('/admin/products');
  const { send, busy } = useAdminSend();
  const [form, setForm] = useState<Form | null>(null);
  const [message, setMessage] = useState('');

  const offer = offers.data?.offers.find((o) => o.id === id);
  useEffect(() => {
    if (!offers.data || form) return;
    setForm(
      offer
        ? {
            name: offer.name,
            type: offer.type,
            value: rupees(offer.valuePaise),
            minRecharge: rupees(offer.minRechargePaise),
            productId: offer.productId,
            days: String(offer.days ?? 7),
            newCustomersOnly: offer.newCustomersOnly,
            startDate: offer.startDate,
            endDate: offer.endDate,
            usageLimit: String(offer.usageLimit),
            active: offer.active,
          }
        : blank(),
    );
  }, [offers.data, form, offer]);

  if (!offers.data || !catalogue.data || !form) {
    return <Loading error={offers.error || catalogue.error} onRetry={() => (offers.reload(), catalogue.reload())} />;
  }
  const set = (change: Partial<Form>) => setForm({ ...form, ...change });
  const bonus = form.type === 'RECHARGE_BONUS';
  const product = catalogue.data.products.find((p) => p.id === form.productId) ?? null;
  // Once used, an offer keeps its type, so its history keeps meaning what it meant.
  const typeLocked = Boolean(offer && offer.uses > 0);

  const save = async () => {
    const body = {
      name: form.name,
      type: form.type,
      valuePaise: paise(form.value),
      minRechargePaise: bonus ? paise(form.minRecharge) : null,
      productId: bonus ? null : form.productId,
      days: bonus ? null : Number(form.days || 0),
      newCustomersOnly: form.newCustomersOnly,
      startDate: form.startDate,
      endDate: form.endDate,
      usageLimit: Number(form.usageLimit || 0),
      active: form.active,
    };
    try {
      if (offer) await send(`/admin/offers/${offer.id}`, 'PUT', body);
      else await send('/admin/offers', 'POST', body);
      if (router.canGoBack()) router.back();
      else router.replace('/admin/offers');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const preview = offerSummary({
    type: form.type,
    valuePaise: paise(form.value),
    minRechargePaise: paise(form.minRecharge),
    days: Number(form.days || 0),
    product,
  });

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen header={<Header title={offer ? 'Edit offer' : 'New offer'} back="/admin/offers" />}>
        <Card>
          <Title>{form.name || 'Offer name'}</Title>
          <Muted>{preview}</Muted>
          {offer && (
            <Muted>{`Used ${offer.uses} ${offer.uses === 1 ? 'time' : 'times'} by ${offer.customersUsed} ${
              offer.customersUsed === 1 ? 'customer' : 'customers'
            }.`}</Muted>
          )}
        </Card>

        <Card>
          <Field label="Kind of offer">
            <View style={styles.wrap}>
              <Chip label="Recharge bonus" selected={bonus} onPress={() => !typeLocked && set({ type: 'RECHARGE_BONUS' })} />
              <Chip label="Intro price" selected={!bonus} onPress={() => !typeLocked && set({ type: 'INTRO_PRICE' })} />
            </View>
            {typeLocked && <Muted>This offer has been used, so its kind cannot change. Add a new offer instead.</Muted>}
          </Field>
          <Field label="Name customers see">
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={(name) => set({ name })}
              placeholder={bonus ? '₹100 bonus on a ₹2,000 recharge' : 'Welcome week: milk at ₹1'}
              placeholderTextColor={colors.muted}
              maxLength={80}
            />
          </Field>

          {bonus ? (
            <View style={styles.pair}>
              <View style={{ flex: 1 }}>
                <Field label="Bonus (₹)">
                  <TextInput style={styles.input} value={form.value} onChangeText={(t) => set({ value: decimal(t) })} placeholder="100" placeholderTextColor={colors.muted} keyboardType="decimal-pad" />
                </Field>
              </View>
              <View style={{ flex: 1 }}>
                <Field label="On a recharge of (₹)">
                  <TextInput style={styles.input} value={form.minRecharge} onChangeText={(t) => set({ minRecharge: digits(t) })} placeholder="2000" placeholderTextColor={colors.muted} keyboardType="number-pad" />
                </Field>
              </View>
            </View>
          ) : (
            <>
              <Field label="Product">
                <View style={styles.wrap}>
                  {catalogue.data.products
                    .filter((p) => p.active || p.id === form.productId)
                    .map((p) => (
                      <Chip key={p.id} label={`${p.name} ${p.unit}`} selected={form.productId === p.id} onPress={() => set({ productId: p.id })} />
                    ))}
                </View>
              </Field>
              <View style={styles.pair}>
                <View style={{ flex: 1 }}>
                  <Field label="Intro price (₹)">
                    <TextInput style={styles.input} value={form.value} onChangeText={(t) => set({ value: decimal(t) })} placeholder="1" placeholderTextColor={colors.muted} keyboardType="decimal-pad" />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="For how many days">
                    <TextInput style={styles.input} value={form.days} onChangeText={(t) => set({ days: digits(t) })} placeholder="7" placeholderTextColor={colors.muted} keyboardType="number-pad" />
                  </Field>
                </View>
              </View>
              <Muted>One unit a day is charged at the intro price; any more are at the usual price. Days that are not delivered do not count.</Muted>
            </>
          )}
        </Card>

        <Card>
          <Field label="Who can use it">
            <View style={styles.wrap}>
              <Chip label="Everyone" selected={!form.newCustomersOnly} onPress={() => set({ newCustomersOnly: false })} />
              <Chip label="New customers only" selected={form.newCustomersOnly} onPress={() => set({ newCustomersOnly: true })} />
            </View>
            <Muted>New customers are those who have not had a delivery yet.</Muted>
          </Field>
          <Field label="Uses per customer">
            <TextInput style={styles.input} value={form.usageLimit} onChangeText={(t) => set({ usageLimit: digits(t) })} placeholder="1" placeholderTextColor={colors.muted} keyboardType="number-pad" />
          </Field>
          <View style={styles.pair}>
            <View style={{ flex: 1 }}>
              <Field label="Starts (IST)">
                <TextInput style={styles.input} value={form.startDate} onChangeText={(startDate) => set({ startDate })} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} maxLength={10} />
              </Field>
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Ends (IST)">
                <TextInput style={styles.input} value={form.endDate} onChangeText={(endDate) => set({ endDate })} placeholder="YYYY-MM-DD" placeholderTextColor={colors.muted} maxLength={10} />
              </Field>
            </View>
          </View>
          <Field label="Switched on">
            <View style={styles.wrap}>
              <Chip label="On" selected={form.active} onPress={() => set({ active: true })} />
              <Chip label="Off" selected={!form.active} onPress={() => set({ active: false })} />
            </View>
            <Muted>
              Off stops new uses at once, and intro-price days stop from the next order that locks. A bonus already shown to a customer
              before paying is still paid.
            </Muted>
          </Field>
        </Card>

        {message ? <Notice tone="error">{message}</Notice> : null}
        <Button title={busy ? 'Saving…' : offer ? 'Save changes' : 'Add offer'} disabled={busy} onPress={save} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '700', color: colors.ink },
  pair: { flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 16, color: colors.ink },
});
