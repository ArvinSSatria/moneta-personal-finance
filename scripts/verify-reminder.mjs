import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import typescript from 'typescript';

const storage = new Map();
const scheduled = new Map();
let allowed = true;
let nextId = 1;
const mocks = {
  '@react-native-async-storage/async-storage': { __esModule: true, default: {
    getItem: async (key) => storage.get(key) ?? null,
    setItem: async (key, value) => { storage.set(key, value); },
  } },
  'expo-notifications': {
    SchedulableTriggerInputTypes: { DAILY: 'daily' }, IosAuthorizationStatus: { PROVISIONAL: 3 },
    getPermissionsAsync: async () => ({ granted: allowed }),
    requestPermissionsAsync: async () => ({ granted: allowed }),
    getAllScheduledNotificationsAsync: async () => [...scheduled.entries()].map(([identifier, request]) => ({ identifier, content: request.content })),
    scheduleNotificationAsync: async (request) => { const id = String(nextId++); scheduled.set(id, request); return id; },
    cancelScheduledNotificationAsync: async (id) => { scheduled.delete(id); },
    setNotificationHandler: () => {},
  },
  'react-native': { Platform: { OS: 'ios' } },
};
const nodeRequire = createRequire(import.meta.url);
function load(relativePath) {
  const source = readFileSync(resolve(relativePath), 'utf8');
  const code = typescript.transpileModule(source, { compilerOptions: {
    module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022,
  } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => mocks[name] ?? nodeRequire(name), module, module.exports);
  return module.exports;
}
const reminder = load('src/features/reminders/daily-reminder.ts');
assert.deepEqual(await reminder.getDailyReminderSettings(), { enabled: false, hour: 20, minute: 0 });
assert.equal(reminder.validReminderTime(23, 59), true);
assert.equal(reminder.validReminderTime(24, 0), false);
await reminder.saveDailyReminder({ enabled: true, hour: 20, minute: 30 }, 'id');
assert.equal(scheduled.size, 1);
assert.equal([...scheduled.values()][0].trigger.hour, 20);
assert.match([...scheduled.values()][0].content.body, /Moneters/);
await reminder.saveDailyReminder({ enabled: true, hour: 21, minute: 15 }, 'en');
assert.equal(scheduled.size, 1);
assert.equal([...scheduled.values()][0].trigger.minute, 15);
assert.match([...scheduled.values()][0].content.body, /Have you logged/);
allowed = false;
await assert.rejects(reminder.saveDailyReminder({ enabled: true, hour: 22, minute: 0 }, 'id'));
assert.equal(scheduled.size, 1);
await reminder.saveDailyReminder({ enabled: false, hour: 21, minute: 15 }, 'en');
assert.equal(scheduled.size, 0);
assert.equal((await reminder.getDailyReminderSettings()).enabled, false);
const faq = load('src/features/help/faq-data.ts');
assert.ok(faq.FAQ_ITEMS.length >= 35);
for (const entry of faq.FAQ_ITEMS) {
  assert.ok(entry.question.id && entry.question.en && entry.answer.id && entry.answer.en);
  assert.ok(faq.FAQ_SECTIONS.some((section) => section.key === entry.section));
}
console.log(`Daily reminder scheduling and ${faq.FAQ_ITEMS.length} bilingual FAQ entries: OK`);
