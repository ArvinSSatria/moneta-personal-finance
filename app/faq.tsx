import { ChevronDown, ChevronRight, Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';
import { BackLink } from '@/src/components/back-link';
import { Input } from '@/src/components/form-controls';
import { PageHeader, Screen, Surface } from '@/src/components/screen';
import { FAQ_ITEMS, FAQ_SECTIONS } from '@/src/features/help/faq-data';
import { useI18n } from '@/src/i18n';
import { radius, spacing, typography } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

export default function FaqScreen() {
  const { colors } = useTheme();
  const { language, t } = useI18n();
  const [query, setQuery] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const normalized = query.trim().toLocaleLowerCase();
  const matches = FAQ_ITEMS.map((entry, index) => ({ ...entry, index })).filter((entry) => !normalized ||
    `${entry.question[language]} ${entry.answer[language]}`.toLocaleLowerCase().includes(normalized));
  return <Screen>
    <BackLink label="Profile" />
    <PageHeader eyebrow="HELP" title="Frequently asked questions" subtitle="Find answers about using Moneta and keeping your data safe." />
    <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Search color={colors.muted} size={19} />
      <Input value={query} onChangeText={(value) => { setQuery(value); setOpenIndex(null); }} placeholder="Search questions" accessibilityLabel="Search questions" style={styles.searchInput} />
    </View>
    <Text style={[styles.count, { color: colors.muted }]}>{t('{count} answers', { count: matches.length })}</Text>
    {matches.length === 0 && <Surface><Text style={[styles.answer, { color: colors.muted }]}>{t('No matching questions. Try another keyword.')}</Text></Surface>}
    {FAQ_SECTIONS.map((section) => {
      const entries = matches.filter((entry) => entry.section === section.key);
      if (!entries.length) return null;
      return <View key={section.key} style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title[language]}</Text>
        <Surface compact>{entries.map((entry, position) => <View key={entry.index}
          style={position > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : undefined}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: openIndex === entry.index }}
            onPress={() => setOpenIndex(openIndex === entry.index ? null : entry.index)} style={styles.questionRow}>
            <Text style={[styles.question, { color: colors.text }]}>{entry.question[language]}</Text>
            {openIndex === entry.index ? <ChevronDown color={colors.primary} size={19} /> : <ChevronRight color={colors.muted} size={19} />}
          </Pressable>
          {openIndex === entry.index && <Text style={[styles.answer, { color: colors.muted }]}>{entry.answer[language]}</Text>}
        </View>)}</Surface>
      </View>;
    })}
  </Screen>;
}
const styles = StyleSheet.create({
  search: { borderWidth: 1, borderRadius: radius.md, minHeight: 52, paddingLeft: spacing.md, flexDirection: 'row', alignItems: 'center' },
  searchInput: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', minHeight: 50 },
  count: { fontSize: typography.label }, section: { gap: spacing.sm }, sectionTitle: { fontSize: 18, fontWeight: '700' },
  questionRow: { minHeight: 52, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  question: { flex: 1, fontSize: typography.body, fontWeight: '600', lineHeight: 22 },
  answer: { fontSize: typography.body, lineHeight: 23, paddingBottom: spacing.lg },
});
