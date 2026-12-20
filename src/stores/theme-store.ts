import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { ThemeMode } from '@/src/theme/tokens';

type ThemeState = { mode: ThemeMode; setMode: (mode: ThemeMode) => void };

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({ mode: 'system', setMode: (mode) => set({ mode }) }),
    { name: 'moneta-theme', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
