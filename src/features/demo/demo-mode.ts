import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type DemoModeState = { enabled: boolean; setEnabled: (enabled: boolean) => void };

export const useDemoModeStore = create<DemoModeState>()(persist(
  (set) => ({ enabled: false, setEnabled: (enabled) => set({ enabled }) }),
  { name: 'moneta-demo-mode-v1', storage: createJSONStorage(() => AsyncStorage),
    partialize: (state) => ({ enabled: state.enabled }) },
));
