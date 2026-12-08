import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { ActionSheet } from '@/components/ActionSheet';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { useAvatar } from '@/components/useAvatar';
import { colors, shadow } from '@/theme';

/** The signed-in person's picture with a camera badge: tapping offers take, choose or remove. */
export function EditableAvatar({ name, size = 72, onError }: { name: string; size?: number; onError?: (message: string) => void }) {
  const { photo, actions, busy, error } = useAvatar();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (error) onError?.(error);
  }, [error, onError]);
  const badge = Math.max(26, size * 0.36);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} disabled={busy} accessibilityRole="button" accessibilityLabel="Change profile photo">
        <View style={[styles.ring, { borderRadius: size / 2 + 4 }]}>
          <Avatar name={name || '?'} photo={photo} size={size} />
          {busy && (
            <View style={[StyleSheet.absoluteFill, styles.busy, { borderRadius: size / 2, margin: 4 }]}>
              <ActivityIndicator color={colors.white} />
            </View>
          )}
        </View>
        <View style={[styles.badge, { width: badge, height: badge, borderRadius: badge / 2 }]}>
          <Icon name="camera" size={badge * 0.55} color={colors.ink} />
        </View>
      </Pressable>
      <ActionSheet visible={open} title="Profile photo" actions={actions} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  ring: { padding: 4, backgroundColor: colors.white, ...shadow },
  busy: { backgroundColor: 'rgba(17, 27, 83, 0.45)', alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    backgroundColor: colors.sun,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
