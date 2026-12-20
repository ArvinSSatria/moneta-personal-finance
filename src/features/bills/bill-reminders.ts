import { format, subDays } from 'date-fns';
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';
import { listBills } from '@/src/database/repositories/bills';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import type { Language } from '@/src/i18n';

const TAG = 'moneta-bill-reminder';
const CHANNEL = 'moneta-bills';

function permitted(status: Notifications.NotificationPermissionsStatus): boolean {
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}
async function channel(language: Language) {
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: language === 'id' ? 'Pengingat tagihan' : 'Bill reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}
export async function ensureBillReminderPermission(language: Language): Promise<void> {
  if (useDemoModeStore.getState().enabled) throw new Error('Bill reminders are unavailable in demo mode.');
  if (Platform.OS === 'web') throw new Error('Bill reminders are available on iPhone and Android.');
  await channel(language);
  let status = await Notifications.getPermissionsAsync();
  if (!permitted(status)) status = await Notifications.requestPermissionsAsync();
  if (!permitted(status)) throw new Error('Allow notifications in device settings to turn on bill reminders.');
}

export async function syncBillReminders(db: SQLiteDatabase, language: Language): Promise<void> {
  if (Platform.OS === 'web') return;
  const scope = useDemoModeStore.getState().enabled ? 'demo' : 'personal';
  const old = (await Notifications.getAllScheduledNotificationsAsync()).filter(
    (item) => item.content.data?.billReminder === TAG && item.content.data?.scope === scope,
  );
  if (scope === 'demo') {
    for (const item of old) await Notifications.cancelScheduledNotificationAsync(item.identifier);
    return;
  }
  const bills = (await listBills(db)).filter((bill) => bill.active && bill.reminder_days !== null);
  if (!bills.length) {
    for (const item of old) await Notifications.cancelScheduledNotificationAsync(item.identifier);
    return;
  }
  const permission = await Notifications.getPermissionsAsync();
  if (!permitted(permission)) {
    for (const item of old) await Notifications.cancelScheduledNotificationAsync(item.identifier);
    return;
  }
  await channel(language);
  const scheduled: string[] = [];
  try {
    for (const bill of bills) {
      const [year, month, day] = bill.next_due_date.split('-').map(Number);
      const due = new Date(year, month - 1, day, 9, 0, 0, 0);
      const reminder = subDays(due, bill.reminder_days!);
      if (reminder.getTime() <= Date.now()) continue;
      if (scheduled.length >= 20) break;
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: language === 'id' ? `Tagihan: ${bill.name}` : `Bill: ${bill.name}`,
          body: language === 'id'
            ? `Jatuh tempo ${format(due, 'dd/MM/yyyy')}. Buka Moneta untuk meninjau.`
            : `Due ${format(due, 'dd/MM/yyyy')}. Open Moneta to review.`,
          data: { billReminder: TAG, scope, billId: bill.id }, sound: 'default',
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder,
          ...(Platform.OS === 'android' ? { channelId: CHANNEL } : {}) },
      });
      scheduled.push(id);
    }
    for (const item of old) await Notifications.cancelScheduledNotificationAsync(item.identifier);
  } catch (cause) {
    for (const id of scheduled) await Notifications.cancelScheduledNotificationAsync(id);
    throw cause;
  }
}
