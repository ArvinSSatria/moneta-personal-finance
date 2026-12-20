import { Tabs } from 'expo-router';
import { ChartNoAxesCombined, House, ListFilter, Plus, UserRound, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/src/components/app-text';

import { useI18n } from '@/src/i18n';
import { spacing } from '@/src/theme/tokens';
import { useTheme } from '@/src/theme/use-theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const tabIcons: Record<string, LucideIcon> = {
  index: House,
  activity: ListFilter,
  stats: ChartNoAxesCombined,
  profile: UserRound,
};

const tabLabels: Record<string, string> = {
  index: 'Home',
  activity: 'Activity',
  add: 'Add',
  stats: 'Stats',
  profile: 'Profile',
};

export function AppTabBar({ state, emitter, navigateToTab, insets }: TabBarProps) {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const press = (key: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(key);
  };
  const addRoute = state.routes.find((route) => route.name === 'add');
  const addFocused = addRoute?.key === state.routes[state.index]?.key;
  if (keyboardVisible) return null;

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.border,
      paddingBottom: Math.max(insets.bottom, spacing.xs) }]}>
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          if (route.name === 'add') return <View key={route.key} style={styles.tab} />;
          const Icon = tabIcons[route.name] ?? House;
          const focused = index === state.index;
          const color = focused ? colors.primary : colors.muted;
          const label = t(tabLabels[route.name] ?? route.name);
          return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: focused }}
            onPress={() => press(route.key, focused)} onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            style={styles.tab}>
            <Icon color={color} size={21} strokeWidth={focused ? 2.2 : 1.9} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color, fontWeight: focused ? '700' : '600' }]}>{label}</Text>
          </Pressable>;
        })}
      </View>
      {addRoute && <Pressable accessibilityRole="tab" accessibilityLabel={t('Add')}
        accessibilityState={{ selected: addFocused }} onPress={() => press(addRoute.key, Boolean(addFocused))}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: addRoute.key })} style={styles.addAction}>
        <View style={[styles.addIcon, { backgroundColor: colors.primary, borderColor: colors.surface, shadowColor: colors.primary }]}>
          <Plus color={scheme === 'dark' ? '#101923' : '#FFFFFF'} size={25} strokeWidth={2.4} />
        </View>
        <Text numberOfLines={1} style={[styles.label, styles.addLabel, { color: colors.primary, fontWeight: '700' }]}>{t('Add')}</Text>
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'relative', borderTopWidth: 1 },
  row: { height: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg },
  tab: { flex: 1, minWidth: 0, height: 58, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 10.5, textAlign: 'center' },
  addAction: { position: 'absolute', top: -21, left: '50%', marginLeft: -40, width: 80, height: 81, alignItems: 'center', zIndex: 2 },
  addIcon: { width: 56, height: 56, borderRadius: 28, borderWidth: 3, alignItems: 'center', justifyContent: 'center',
    shadowOpacity: 0.16, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  addLabel: { marginTop: 3 },
});
