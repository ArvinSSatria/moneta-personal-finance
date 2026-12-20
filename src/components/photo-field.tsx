import { Camera, ImagePlus, Trash2, UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { InlineMessage } from '@/src/components/form-controls';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';
import { pickPhoto } from '@/src/utils/photos';

export function PhotoField({ uri, onChange, profile = false }: {
  uri: string | null; onChange: (uri: string | null) => void; profile?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const choose = async (source: 'camera' | 'gallery') => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const selected = await pickPhoto(source);
      if (selected) onChange(selected);
    } catch (cause) {
      setError(t(cause instanceof Error ? cause.message : 'Could not select photo.'));
    } finally { setBusy(false); }
  };
  const preview = uri
    ? <Image source={{ uri }} style={profile ? styles.profileImage : [styles.transactionImage, { backgroundColor: colors.softPrimary }]} />
    : profile
      ? <View style={[styles.profileImage, styles.placeholder, { backgroundColor: colors.softPrimary }]}><UserRound color={colors.primary} size={34} /></View>
      : null;
  if (profile) {
    return <View style={styles.field}>
      <View style={styles.profileRow}>
        {preview}
        <View style={styles.profileDetails}>
          <Text style={[styles.label, { color: colors.text }]}>{t('Profile photo')}</Text>
          <Pressable onPress={() => void choose('gallery')} accessibilityRole="button" disabled={busy} style={styles.profileAction}>
            <ImagePlus color={colors.primary} size={17} /><Text style={[styles.actionText, { color: colors.primary }]}>{t('Choose from gallery')}</Text>
          </Pressable>
          <Pressable onPress={() => void choose('camera')} accessibilityRole="button" disabled={busy} style={styles.profileAction}>
            <Camera color={colors.primary} size={17} /><Text style={[styles.actionText, { color: colors.primary }]}>{t('Take photo')}</Text>
          </Pressable>
          {uri && <Pressable onPress={() => onChange(null)} accessibilityRole="button" style={styles.profileAction}>
            <Trash2 color={colors.expense} size={16} /><Text style={[styles.actionText, { color: colors.expense }]}>{t('Remove photo')}</Text>
          </Pressable>}
        </View>
      </View>
      {error && <InlineMessage message={error} danger />}
    </View>;
  }
  return <View style={styles.field}>
    <Text style={[styles.label, { color: colors.text }]}>{t('Photo (optional)')}</Text>
    {preview}
    <View style={styles.actions}>
      <Pressable onPress={() => void choose('camera')} accessibilityRole="button" disabled={busy}
        style={[styles.action, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Camera color={colors.primary} size={17} /><Text style={[styles.actionText, { color: colors.primary }]}>{t('Take photo')}</Text>
      </Pressable>
      <Pressable onPress={() => void choose('gallery')} accessibilityRole="button" disabled={busy}
        style={[styles.action, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <ImagePlus color={colors.primary} size={17} /><Text style={[styles.actionText, { color: colors.primary }]}>{t('Choose from gallery')}</Text>
      </Pressable>
    </View>
    {uri && <Pressable onPress={() => onChange(null)} accessibilityRole="button" style={styles.remove}>
      <Trash2 color={colors.expense} size={16} /><Text style={[styles.actionText, { color: colors.expense }]}>{t('Remove photo')}</Text>
    </Pressable>}
    {error && <InlineMessage message={error} danger />}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { fontSize: typography.label, fontWeight: '700' },
  profileImage: { width: 88, height: 88, borderRadius: radius.pill },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  profileDetails: { flex: 1, minWidth: 0, gap: spacing.xs },
  profileAction: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  transactionImage: { width: '100%', height: 160, borderRadius: radius.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { minHeight: 42, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  actionText: { fontSize: typography.label, fontWeight: '600' },
  remove: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
