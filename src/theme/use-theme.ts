import { useColorScheme } from 'react-native';

import { useThemeStore } from '@/src/stores/theme-store';
import { palettes } from '@/src/theme/tokens';

export function useTheme() {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((state) => state.mode);
  const scheme = mode === 'system' ? (systemScheme ?? 'light') : mode;
  return { colors: palettes[scheme], scheme, mode };
}
