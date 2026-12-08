import { useState } from 'react';
import { api } from '@/api';
import { useAuth } from '@/auth';
import type { SheetAction } from '@/components/ActionSheet';
import { pickPhoto } from '@/components/photo';

/**
 * Changes the signed-in person's profile picture: the choices to offer, and the upload behind each.
 * The saved session is updated, so every screen showing the picture changes at once.
 */
export function useAvatar() {
  const { session, updateUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const change = async (camera: boolean) => {
    if (!session) return;
    setError('');
    try {
      const data = await pickPhoto({ camera });
      if (!data) return;
      setBusy(true);
      const { avatarUrl } = await api<{ avatarUrl: string }>('/me/avatar', { token: session.token, method: 'POST', body: { data } });
      await updateUser({ ...session.user, avatarUrl });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!session) return;
    setError('');
    setBusy(true);
    try {
      await api('/me/avatar', { token: session.token, method: 'DELETE' });
      await updateUser({ ...session.user, avatarUrl: null });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const actions: SheetAction[] = [
    { label: 'Take a photo', icon: 'camera', onPress: () => change(true) },
    { label: 'Choose from gallery', icon: 'image', onPress: () => change(false) },
    ...(session?.user.avatarUrl ? [{ label: 'Remove photo', icon: 'trash' as const, onPress: remove, danger: true }] : []),
  ];

  return { photo: session?.user.avatarUrl ?? null, actions, busy, error };
}
