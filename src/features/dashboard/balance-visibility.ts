import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type BalanceVisibilityState = {
  visible: boolean;
  toggle: () => void;
};

export const useBalanceVisibility = create<BalanceVisibilityState>()(persist(
  (set) => ({ visible: false, toggle: () => set((state) => ({ visible: !state.visible })) }),
  { name: 'moneta-balance-visibility', storage: createJSONStorage(() => AsyncStorage) },
));
