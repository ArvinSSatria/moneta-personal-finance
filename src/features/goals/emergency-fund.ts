import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { getSetting, setSetting } from '@/src/database/repositories/settings';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import type { Language } from '@/src/i18n';

const GOAL_KEY = 'emergency_fund_goal_id';
const DAY_KEY = 'emergency_fund_reminder_day';
const TAG = 'moneta-emergency-fund-reminder';
const CHANNEL = 'moneta-emergency-fund';

export type EmergencyFundSettings = { goalId: number | null; reminderDay: number | null };

export async function getEmergencyFundSettings(db: SQLiteDatabase): Promise<EmergencyFundSettings> {
  const [goal, day] = await Promise.all([getSetting(db, GOAL_KEY), getSetting(db, DAY_KEY)]);
  const goalId = Number(goal);
  const reminderDay = Number(day);
  return {
    goalId: Number.isSafeInteger(goalId) && goalId > 0 ? goalId : null,
    reminderDay: Number.isInteger(reminderDay) && reminderDay >= 1 && reminderDay <= 28 ? reminderDay : null,
  };
}

function permitted(status: Notifications.NotificationPermissionsStatus): boolean {
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

export async function ensureEmergencyReminderPermission(language: Language): Promise<void> {
  if (useDemoModeStore.getState().enabled) throw new Error('Savings reminders are unavailable in demo mode.');
  if (Platform.OS === 'web') throw new Error('Savings reminders are available on iPhone and Android.');
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: language === 'id' ? 'Pengingat dana darurat' : 'Emergency fund reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  let status = await Notifications.getPermissionsAsync();
  if (!permitted(status)) status = await Notifications.requestPermissionsAsync();
  if (!permitted(status)) throw new Error('Allow notifications in device settings to turn on savings reminders.');
}

export async function saveEmergencyFundSettings(db: SQLiteDatabase, settings: EmergencyFundSettings, language: Language): Promise<void> {
  if (settings.goalId !== null && (!Number.isSafeInteger(settings.goalId) || settings.goalId <= 0)) throw new Error('Invalid savings goal.');
  if (settings.reminderDay !== null && (!Number.isInteger(settings.reminderDay) || settings.reminderDay < 1 || settings.reminderDay > 28)) {
    throw new Error('Choose a day from 1 to 28.');
  }
  if (settings.goalId && settings.reminderDay) await ensureEmergencyReminderPermission(language);
  await db.withTransactionAsync(async () => {
    await setSetting(db, GOAL_KEY, settings.goalId ? String(settings.goalId) : '');
    await setSetting(db, DAY_KEY, settings.goalId && settings.reminderDay ? String(settings.reminderDay) : '');
  });
  await syncEmergencyFundReminder(db, language);
}

export async function syncEmergencyFundReminder(db: SQLiteDatabase, language: Language): Promise<void> {
  if (Platform.OS === 'web') return;
  if (useDemoModeStore.getState().enabled) return;
  const old = (await Notifications.getAllScheduledNotificationsAsync()).filter((item) => item.content.data?.reminder === TAG);
  const { goalId, reminderDay } = await getEmergencyFundSettings(db);
  const goal = goalId ? await db.getFirstAsync<{ name: string; target_amount: number; saved: number }>(`
    SELECT g.name, g.target_amount, COALESCE(SUM(c.amount), 0) AS saved
    FROM savings_goals g LEFT JOIN goal_contributions c ON c.goal_id = g.id
    WHERE g.id = ? GROUP BY g.id`, goalId) : null;
  if (!goal || !reminderDay || goal.saved >= goal.target_amount) {
    for (const item of old) await Notifications.cancelScheduledNotificationAsync(item.identifier);
    return;
  }
  if (!permitted(await Notifications.getPermissionsAsync())) return;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: language === 'id' ? 'Pengingat dana darurat' : 'Emergency fund reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: language === 'id' ? 'Setor dana darurat' : 'Add to your emergency fund',
      body: language === 'id' ? `Saatnya menambah tabungan ${goal.name}.` : `Time to add to ${goal.name}.`,
      data: { reminder: TAG, goalId }, sound: 'default',
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: reminderDay, hour: 9, minute: 0,
      ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}) },
  });
  try { for (const item of old) await Notifications.cancelScheduledNotificationAsync(item.identifier); }
  catch (cause) { await Notifications.cancelScheduledNotificationAsync(id); throw cause; }
}
