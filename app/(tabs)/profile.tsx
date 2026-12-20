import { router, type Href } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Bell, CalendarClock, ChartPie, Check, ChevronRight, CircleHelp, FileDown, Gem, HandCoins, Languages, LockKeyhole, Moon, RotateCcw, Smartphone, Sparkles, Sun, Tags, Target, WalletCards } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { InlineMessage } from '@/src/components/form-controls';
import { getProfile } from '@/src/database/repositories/profile';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { DatabaseSummary } from '@/src/features/profile/database-summary';
import { useI18n, useLanguageStore, type Language } from '@/src/i18n';
import { useThemeStore } from '@/src/stores/theme-store';
import { radius, spacing, typography, type ThemeMode } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

const options = [
  { mode: 'system', label: 'Use system setting', Icon: Smartphone },
  { mode: 'light', label: 'Light', Icon: Sun },
  { mode: 'dark', label: 'Dark', Icon: Moon },
] as const;

export default function ProfileScreen() {
  const db = useSQLiteContext();
  const { colors, mode, scheme } = useTheme();
  const { language, t } = useI18n();
  const setMode = useThemeStore((state) => state.setMode);
  const setLanguage = useLanguageStore((state) => state.setLanguage);
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const setDemoEnabled = useDemoModeStore((state) => state.setEnabled);
  const [name, setName] = useState('Arvin');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    getProfile(db).then((profile) => {
      if (active) { setName(profile.name); setPhotoUri(profile.photoUri); setProfileError(null); }
    }).catch((cause: unknown) => {
      if (active) setProfileError(cause instanceof Error ? cause.message : 'Could not load profile.');
    });
    return () => { active = false; };
  }, [db]));

  return (
    <Screen>
      <PageHeader eyebrow="PREFERENCES" title="Profile" subtitle="Make Moneta feel right for you." />
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Personal profile')}</Text>
        <Surface compact>
          <Pressable onPress={() => router.push('/profile/edit')} accessibilityRole="button" accessibilityLabel={t('Edit profile')} style={styles.profileRow}>
            {photoUri
              ? <Image source={{ uri: photoUri }} style={styles.avatar} />
              : <View style={[styles.avatar, styles.avatarPlaceholder, { backgroundColor: colors.primary }]}>
                  <Text style={[styles.avatarInitial, { color: scheme === 'dark' ? '#101923' : '#FFFFFF' }]}>{name.trim().charAt(0).toLocaleUpperCase() || 'A'}</Text>
                </View>}
            <Text style={[styles.profileName, { color: colors.text }]} numberOfLines={2}>{name}</Text>
            <ChevronRight color={colors.muted} size={20} />
          </Pressable>
        </Surface>
        {profileError && <InlineMessage message={profileError} danger />}
      </View>
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Appearance')}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{t('Choose how the app looks on your iPhone.')}</Text>
        <Surface compact>
          {options.map(({ mode: option, label, Icon }, index) => (
            <Pressable key={option} onPress={() => setMode(option as ThemeMode)} accessibilityRole="radio" accessibilityState={{ checked: mode === option }} style={[styles.option, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Icon color={mode === option ? colors.primary : colors.muted} size={20} />
              <Text style={[styles.optionLabel, { color: colors.text }]}>{t(label)}</Text>
              {mode === option && <View style={[styles.check, { backgroundColor: colors.softPrimary }]}><Check color={colors.primary} size={17} /></View>}
            </Pressable>
          ))}
        </Surface>
      </View>
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Language')}</Text>
        <Text style={[styles.description, { color: colors.muted }]}>{t('Choose the language used throughout Moneta.')}</Text>
        <Surface compact>
          {([{ code: 'id', label: 'Bahasa Indonesia' }, { code: 'en', label: 'English' }] as const).map(({ code, label }, index) => (
            <Pressable key={code} onPress={() => setLanguage(code as Language)} accessibilityRole="radio" accessibilityState={{ checked: language === code }} accessibilityLabel={label}
              style={[styles.option, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Languages color={language === code ? colors.primary : colors.muted} size={20} />
              <Text style={[styles.optionLabel, { color: colors.text }]}>{label}</Text>
              {language === code && <View style={[styles.check, { backgroundColor: colors.softPrimary }]}><Check color={colors.primary} size={17} /></View>}
            </Pressable>
          ))}
        </Surface>
      </View>
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Demo data')}</Text>
        <Surface compact>
          <Pressable onPress={() => setDemoEnabled(!demoEnabled)} accessibilityRole="switch"
            accessibilityState={{ checked: demoEnabled }} accessibilityLabel={t('Enable demo data')} style={styles.demoRow}>
            <Sparkles color={colors.primary} size={20} />
            <Text style={[styles.demoTitle, { color: colors.text }]}>{t('Enable demo data')}</Text>
            <View style={[styles.demoTrack, { backgroundColor: demoEnabled ? colors.primary : colors.border,
              justifyContent: demoEnabled ? 'flex-end' : 'flex-start' }]}>
              <View style={[styles.demoThumb, { backgroundColor: colors.surface }]} />
            </View>
          </Pressable>
        </Surface>
      </View>
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Your finances')}</Text>
        <Surface compact>
          <Pressable onPress={() => router.push('/wallets' as Href)} accessibilityRole="button" style={styles.option}>
            <WalletCards color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Wallets')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/categories' as Href)} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <Tags color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Categories')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/budgets')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <ChartPie color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Budgets')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/holdings')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <Gem color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Assets')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/goals')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <Target color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Savings goals')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/debts')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <HandCoins color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Debts and receivables')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/bills')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <CalendarClock color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Bills & recurring transactions')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
        </Surface>
      </View>
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Security & data')}</Text>
        <Surface compact>
          <Pressable onPress={() => router.push('/security/pin')} accessibilityRole="button" style={styles.option}>
            <LockKeyhole color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('App PIN')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          {!demoEnabled && <Pressable onPress={() => router.push('/backup')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <FileDown color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Export data')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>}
          {!demoEnabled && <Pressable onPress={() => router.push('/security/reset')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <RotateCcw color={colors.expense} size={20} />
            <Text style={[styles.optionLabel, { color: colors.expense }]}>{t('Reset data')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>}
        </Surface>
        {demoEnabled && <Text style={[styles.securityHint, { color: colors.muted }]}>{t('Backups and reset are available in personal mode.')}</Text>}
      </View>
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('Help & reminders')}</Text>
        <Surface compact>
          <Pressable onPress={() => router.push('/reminders')} accessibilityRole="button" style={styles.option}>
            <Bell color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('Daily reminder')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Pressable onPress={() => router.push('/faq')} accessibilityRole="button" style={[styles.option, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <CircleHelp color={colors.primary} size={20} />
            <Text style={[styles.optionLabel, { color: colors.text }]}>{t('FAQ')}</Text>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
        </Surface>
      </View>
      <DatabaseSummary />
      <View style={styles.section}>
        <Text style={[styles.heading, { color: colors.text }]}>{t('About Moneta')}</Text>
        <Surface><Text style={[styles.description, { color: colors.muted }]}>{t('A private space for your personal finances. Your financial tools will be added step by step.')}</Text></Surface>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  profileRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: radius.pill },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: 22, fontWeight: '700' },
  profileName: { flex: 1, fontSize: typography.body, fontWeight: '700', lineHeight: 22 },
  heading: { fontSize: 19, fontWeight: '700' },
  description: { fontSize: typography.body, lineHeight: 22 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  optionLabel: { flex: 1, fontSize: typography.body, fontWeight: '600' },
  demoRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  demoTitle: { flex: 1, fontSize: typography.body, fontWeight: '600' },
  demoTrack: { width: 46, height: 28, borderRadius: radius.pill, padding: 3, flexDirection: 'row', alignItems: 'center' },
  demoThumb: { width: 22, height: 22, borderRadius: radius.pill },
  securityHint: { fontSize: typography.caption, lineHeight: 17, paddingHorizontal: spacing.sm },
  check: { width: 26, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
