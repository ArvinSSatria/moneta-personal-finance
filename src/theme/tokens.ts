export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
export const typography = { caption: 12, body: 15, label: 13, title: 23, display: 30 } as const;

export const palettes = {
  light: {
    background: '#F5F7FA', surface: '#FFFFFF', primary: '#315F91', text: '#172B43',
    muted: '#718196', border: '#E5EBF1', income: '#16845B', expense: '#C65B5B',
    softPrimary: '#EAF1F8', softIncome: '#E8F5EF', softExpense: '#FAEEEE',
  },
  dark: {
    background: '#101923', surface: '#192635', primary: '#78A9DF', text: '#EDF2F8',
    muted: '#A0AEC0', border: '#2A3A4B', income: '#65D6A2', expense: '#F28C8C',
    softPrimary: '#213B54', softIncome: '#1C4036', softExpense: '#493337',
  },
} as const;

export type ThemeMode = 'system' | 'light' | 'dark';
