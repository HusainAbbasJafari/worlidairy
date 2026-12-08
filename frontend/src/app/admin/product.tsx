import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAdmin, useAdminSend, type AdminProduct } from '@/admin/api';
import { Header } from '@/components/Header';
import { pickPhoto } from '@/components/photo';
import { Button, Card, Chip, Loading, Muted, Notice, ProductImage, Screen, Title } from '@/components/ui';
import { colors } from '@/theme';

interface Form {
  name: string;
  unit: string;
  rupees: string;
  imageUrl: string;
  /** An uploaded photo, or null for the category's built-in picture. */
  photoUrl: string | null;
  description: string;
  highlights: string;
  active: boolean;
}

const blank: Form = { name: '', unit: '', rupees: '', imageUrl: 'milk', photoUrl: null, description: '', highlights: '', active: true };

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

/** Add a product (no id) or edit one. */
export default function AdminProductForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, reload } = useAdmin<{ products: AdminProduct[]; families: string[] }>('/admin/products');
  const { send, busy } = useAdminSend();
  const [form, setForm] = useState<Form | null>(null);
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);

  const product = data?.products.find((p) => p.id === id);
  useEffect(() => {
    if (!data || form) return;
    setForm(
      product
        ? {
            name: product.name,
            unit: product.unit,
            rupees: String(product.pricePaise / 100),
            imageUrl: product.imageUrl ?? 'milk',
            photoUrl: product.photoUrl ?? null,
            description: product.description,
            highlights: product.highlights.join(', '),
            active: product.active,
          }
        : blank,
    );
  }, [data, form, product]);

  if (!data || !form) return <Loading error={error} onRetry={reload} />;
  const set = (change: Partial<Form>) => setForm({ ...form, ...change });

  // The photo is stored as soon as it is picked; the product points at it when saved.
  const upload = async (camera: boolean) => {
    setMessage('');
    try {
      const data = await pickPhoto({ camera });
      if (!data) return;
      setUploading(true);
      const { url } = await send<{ url: string }>('/admin/images', 'POST', { data });
      set({ photoUrl: url });
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const body = {
      name: form.name,
      unit: form.unit,
      pricePaise: Math.round(Number(form.rupees) * 100),
      imageUrl: form.imageUrl,
      photoUrl: form.photoUrl,
      description: form.description,
      highlights: form.highlights
        .split(',')
        .map((h) => h.trim())
        .filter(Boolean),
      active: form.active,
    };
    try {
      if (product) await send(`/admin/products/${product.id}`, 'PUT', body);
      else await send('/admin/products', 'POST', body);
      if (router.canGoBack()) router.back();
      else router.replace('/admin/products');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Screen header={<Header title={product ? 'Edit product' : 'New product'} back="/admin/products" />}>
        <Card>
          <View style={styles.preview}>
            <ProductImage name={form.imageUrl} photo={form.photoUrl} size={64} />
            <View style={{ flex: 1 }}>
              <Title>{form.name || 'Product name'}</Title>
              <Muted>
                {form.unit || 'Pack size'} · ₹{form.rupees || '0'}
              </Muted>
            </View>
          </View>
          <Field label="Name">
            <TextInput style={styles.input} value={form.name} onChangeText={(name) => set({ name })} placeholder="Desi A2 Milk" placeholderTextColor={colors.muted} />
          </Field>
          <View style={styles.pair}>
            <View style={{ flex: 1 }}>
              <Field label="Pack size">
                <TextInput style={styles.input} value={form.unit} onChangeText={(unit) => set({ unit })} placeholder="500 ml" placeholderTextColor={colors.muted} />
              </Field>
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Price (₹)">
                <TextInput
                  style={styles.input}
                  value={form.rupees}
                  onChangeText={(t) => set({ rupees: t.replace(/[^0-9.]/g, '') })}
                  placeholder="60"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                />
              </Field>
            </View>
          </View>
          <Field label="Photo">
            <View style={styles.photoRow}>
              <ProductImage name={form.imageUrl} photo={form.photoUrl} size={96} />
              <View style={{ flex: 1, gap: 8 }}>
                <Button small icon="image" title={uploading ? 'Uploading…' : form.photoUrl ? 'Change photo' : 'Upload photo'} disabled={uploading || busy} onPress={() => upload(false)} />
                <Button small variant="secondary" icon="camera" title="Take a photo" disabled={uploading || busy} onPress={() => upload(true)} />
                {form.photoUrl && <Button small variant="secondary" title="Use the category picture" onPress={() => set({ photoUrl: null })} />}
              </View>
            </View>
            <Muted>A square photo works best. It is shrunk before upload; JPEG, PNG or WebP.</Muted>
          </Field>
          <Field label="Category">
            <View style={styles.wrap}>
              {data.families.map((f) => (
                <Chip key={f} label={f[0]!.toUpperCase() + f.slice(1)} selected={form.imageUrl === f} onPress={() => set({ imageUrl: f })} />
              ))}
            </View>
            <Muted>Sets where it shows in the shop, its colours, and the picture used when there is no photo.</Muted>
          </Field>
          <Field label="Description">
            <TextInput
              style={[styles.input, styles.multiline]}
              value={form.description}
              onChangeText={(description) => set({ description })}
              placeholder="What makes it good, in a sentence or two"
              placeholderTextColor={colors.muted}
              multiline
              maxLength={600}
            />
          </Field>
          <Field label="Highlights">
            <TextInput
              style={styles.input}
              value={form.highlights}
              onChangeText={(highlights) => set({ highlights })}
              placeholder="A2 protein, Glass bottle, Same-day fresh"
              placeholderTextColor={colors.muted}
            />
            <Muted>Up to 6, separated by commas.</Muted>
          </Field>
          <Field label="On sale">
            <View style={styles.wrap}>
              <Chip label="On sale" selected={form.active} onPress={() => set({ active: true })} />
              <Chip label="Off" selected={!form.active} onPress={() => set({ active: false })} />
            </View>
            <Muted>Off hides it from the shop. Customers who already subscribe keep getting it until they change their subscription.</Muted>
          </Field>
        </Card>
        {product && <Notice tone="info">A new price applies from the next order that locks. Orders already locked keep the old price.</Notice>}
        {message ? <Notice tone="error">{message}</Notice> : null}
        <Button title={busy ? 'Saving…' : product ? 'Save changes' : 'Add product'} disabled={busy} onPress={save} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '700', color: colors.ink },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pair: { flexDirection: 'row', gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { backgroundColor: colors.page, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, padding: 14, fontSize: 16, color: colors.ink },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
});
