import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { Screen } from '@/src/components/screen';
import { useI18n } from '@/src/i18n';
import { fontFamilies } from '@/src/theme/fonts';
import { spacing } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

export default function NotFoundScreen() {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Screen>
      <View style={styles.container}>
        <Text style={[styles.title, { color: colors.text }]}>{t('Page not found')}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{t('This page is not available in Moneta.')}</Text>
        <Link href="/" style={[styles.link, { color: colors.primary }]}>{t('Go to Home')}</Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { paddingTop: 80, alignItems: 'center', gap: spacing.md },
  title: { fontSize: 24, fontWeight: '700' },
  description: { fontSize: 15, textAlign: 'center' },
  link: { fontSize: 15, fontFamily: fontFamilies.semibold, marginTop: spacing.lg },
});
