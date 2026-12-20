import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Language } from '@/src/i18n';

const STORAGE_KEY = 'moneta-daily-reminder-v1';
const REMINDER_TAG = 'moneta-daily-finance-reminder';
const CHANNEL_ID = 'moneta-daily-reminder';
export type DailyReminderSettings = { enabled: boolean; hour: number; minute: number };
export const DEFAULT_REMINDER: DailyReminderSettings = { enabled: false, hour: 20, minute: 0 };

export function validReminderTime(hour: number, minute: number): boolean {
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isInteger(minute) && minute >= 0 && minute <= 59;
}
export function formatReminderTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
export async function getDailyReminderSettings(): Promise<DailyReminderSettings> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) return DEFAULT_REMINDER;
  try {
    const value = JSON.parse(stored) as Partial<DailyReminderSettings>;
    return typeof value.enabled === 'boolean' && validReminderTime(value.hour ?? -1, value.minute ?? -1)
      ? { enabled: value.enabled, hour: value.hour!, minute: value.minute! } : DEFAULT_REMINDER;
  } catch { return DEFAULT_REMINDER; }
}
export function configureReminderForeground(): void {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({ handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }) });
}
async function scheduledReminderIds(): Promise<string[]> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.filter((item) => item.content.data?.reminder === REMINDER_TAG).map((item) => item.identifier);
}
function permitted(status: Notifications.NotificationPermissionsStatus): boolean {
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}
export async function saveDailyReminder(settings: DailyReminderSettings, language: Language): Promise<void> {
  if (Platform.OS === 'web') throw new Error('Daily reminders are available on iPhone and Android.');
  if (!validReminderTime(settings.hour, settings.minute)) throw new Error('Choose a valid reminder time.');
  if (settings.enabled && Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: language === 'id' ? 'Pengingat harian' : 'Daily reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  let permissions = await Notifications.getPermissionsAsync();
  if (settings.enabled && !permitted(permissions)) permissions = await Notifications.requestPermissionsAsync();
  if (settings.enabled && !permitted(permissions)) throw new Error('Allow notifications in device settings to turn on the reminder.');
  const oldIds = await scheduledReminderIds();
  if (!settings.enabled) {
    for (const id of oldIds) await Notifications.cancelScheduledNotificationAsync(id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    return;
  }
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: language === 'id' ? 'Saatnya mencatat keuangan' : 'Time to log your finances',
      body: language === 'id'
        ? 'Hai, Moneters! Sudah catat pemasukan dan pengeluaran hari ini? Yuk, rapikan sebentar.'
        : "Hi, Moneters! Have you logged today's income and expenses? Take a moment to keep your records tidy.",
      data: { reminder: REMINDER_TAG },
      sound: 'default',
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: settings.hour, minute: settings.minute,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}) },
  });
  try {
    for (const oldId of oldIds) await Notifications.cancelScheduledNotificationAsync(oldId);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (cause) { await Notifications.cancelScheduledNotificationAsync(id); throw cause; }
}
