import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// SecureStore does not exist on web, so the browser uses localStorage.
export const storage = {
  get: async (key: string) =>
    Platform.OS === 'web' ? localStorage.getItem(key) : SecureStore.getItemAsync(key),
  set: async (key: string, value: string) =>
    Platform.OS === 'web' ? localStorage.setItem(key, value) : SecureStore.setItemAsync(key, value),
  remove: async (key: string) =>
    Platform.OS === 'web' ? localStorage.removeItem(key) : SecureStore.deleteItemAsync(key),
};
