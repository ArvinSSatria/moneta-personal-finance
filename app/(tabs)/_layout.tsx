import { Tabs } from 'expo-router';

import { AppTabBar } from '@/src/components/app-tab-bar';
import { useI18n } from '@/src/i18n';

export default function TabLayout() {
  const { t } = useI18n();
  return (
    <Tabs tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: t('Home') }} />
      <Tabs.Screen name="activity" options={{ title: t('Activity') }} />
      <Tabs.Screen name="add" options={{ title: t('Add') }} />
      <Tabs.Screen name="stats" options={{ title: t('Stats') }} />
      <Tabs.Screen name="profile" options={{ title: t('Profile') }} />
    </Tabs>
  );
}
