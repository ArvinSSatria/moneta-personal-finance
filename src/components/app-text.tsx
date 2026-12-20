import type { TextProps } from 'react-native';
import { StyleSheet, Text as NativeText } from 'react-native';

import { fontFamilies } from '@/src/theme/fonts';

export function AppText({ style, ...props }: TextProps) {
  const flattened = StyleSheet.flatten(style) ?? {};
  const requestedWeight = flattened.fontWeight;
  const weight = requestedWeight === 'bold' ? 700 : Number(requestedWeight ?? 400);
  const fontFamily = weight >= 700 ? fontFamilies.semibold : weight >= 500 ? fontFamilies.medium : fontFamilies.regular;
  return <NativeText {...props} style={{ ...flattened, fontWeight: undefined, fontFamily }} />;
}
