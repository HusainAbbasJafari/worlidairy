import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/components/Icon';
import { colors, pastels } from '@/theme';

export interface SheetAction {
  label: string;
  icon: IconName;
  onPress: () => void;
  danger?: boolean;
}

/** A short list of choices that slides up from the bottom, like "Take a photo / Choose from gallery". */
export function ActionSheet({ visible, title, actions, onClose }: { visible: boolean; title: string; actions: SheetAction[]; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.grabber} />
        <Text style={styles.title}>{title}</Text>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            onPress={() => {
              onClose();
              a.onPress();
            }}
            accessibilityRole="button"
          >
            <View style={[styles.icon, { backgroundColor: a.danger ? pastels.rose : pastels.sky }]}>
              <Icon name={a.icon} size={20} color={a.danger ? colors.danger : colors.ink} />
            </View>
            <Text style={[styles.label, a.danger && { color: colors.danger }]}>{a.label}</Text>
          </Pressable>
        ))}
        <Pressable style={styles.cancel} onPress={onClose} accessibilityRole="button">
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(17, 27, 83, 0.35)' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 4,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginBottom: 8 },
  title: { fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: 6, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 14 },
  pressed: { backgroundColor: colors.page },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
  cancel: { marginTop: 8, height: 50, borderRadius: 16, backgroundColor: colors.page, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontWeight: '800', color: colors.ink, fontSize: 15 },
});
