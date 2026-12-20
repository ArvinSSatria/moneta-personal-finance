import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const statsSections = [
  { key: 'overview', label: 'At a glance' },
  { key: 'actionable', label: 'Monthly insights' },
  { key: 'comparison', label: 'Spending comparison' },
  { key: 'budgets', label: 'Budgeted categories' },
  { key: 'trends', label: 'Income and expenses' },
  { key: 'monthly', label: 'This month' },
  { key: 'savings', label: 'Net savings' },
  { key: 'incomeCategories', label: 'Income by category' },
  { key: 'expenseCategories', label: 'Spending by category' },
] as const;

export type StatsSection = (typeof statsSections)[number]['key'];
type Visibility = Record<StatsSection, boolean>;

const defaultVisibility: Visibility = {
  overview: true,
  actionable: true,
  comparison: true,
  budgets: true,
  trends: true,
  monthly: true,
  savings: true,
  incomeCategories: true,
  expenseCategories: true,
};

type StatsVisibilityState = {
  visible: Visibility;
  setVisible: (section: StatsSection, value: boolean) => void;
  showAll: () => void;
};

export const useStatsVisibilityStore = create<StatsVisibilityState>()(
  persist(
    (set) => ({
      visible: defaultVisibility,
      setVisible: (section, value) => set((state) => ({ visible: { ...state.visible, [section]: value } })),
      showAll: () => set({ visible: { ...defaultVisibility } }),
    }),
    { name: 'moneta-stats-visibility', storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => ({ ...current, visible: {
        ...defaultVisibility, ...((persisted as Partial<StatsVisibilityState> | undefined)?.visible ?? {}),
      } }),
    },
  ),
);
