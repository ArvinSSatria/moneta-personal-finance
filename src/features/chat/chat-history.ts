import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChatDraft } from './parse-entry';
import { useDemoModeStore } from '@/src/features/demo/demo-mode';
import { removeStoredPhoto } from '@/src/utils/photos';

const chatHistoryKey = () => useDemoModeStore.getState().enabled ? 'moneta-chat-history-demo-v1' : 'moneta-chat-history-v1';
let pendingWrite: Promise<void> = Promise.resolve();

export type ChatMessage = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  imageUri?: string;
  transactionId?: number;
  goalId?: number;
};

export type ChatHistory = { messages: ChatMessage[]; draft: ChatDraft | null };

function isMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as Partial<ChatMessage>;
  return typeof message.id === 'number' && Number.isFinite(message.id) &&
    (message.role === 'user' || message.role === 'assistant') &&
    typeof message.text === 'string' && typeof message.createdAt === 'string' &&
    !Number.isNaN(Date.parse(message.createdAt)) &&
    (message.imageUri === undefined || typeof message.imageUri === 'string') &&
    (message.transactionId === undefined || typeof message.transactionId === 'number') &&
    (message.goalId === undefined || typeof message.goalId === 'number');
}

export async function loadChatHistory(): Promise<ChatHistory> {
  const key = chatHistoryKey();
  await pendingWrite;
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return { messages: [], draft: null };
  try {
    const value = JSON.parse(raw) as Partial<ChatHistory>;
    return {
      messages: Array.isArray(value.messages) ? value.messages.filter(isMessage) : [],
      draft: value.draft && typeof value.draft === 'object' ? value.draft as ChatDraft : null,
    };
  } catch { return { messages: [], draft: null }; }
}

export async function saveChatHistory(history: ChatHistory): Promise<void> {
  const key = chatHistoryKey();
  const serialized = JSON.stringify(history);
  pendingWrite = pendingWrite.catch(() => undefined).then(() => AsyncStorage.setItem(key, serialized));
  await pendingWrite;
}

export async function photoReferencedByChat(uri: string | null | undefined): Promise<boolean> {
  if (!uri) return false;
  try {
    const history = await loadChatHistory();
    return history.draft?.photoUri === uri || history.messages.some((message) => message.imageUri === uri);
  } catch {
    return true;
  }
}

export async function clearChatHistory(): Promise<void> {
  const key = chatHistoryKey();
  const history = await loadChatHistory();
  await AsyncStorage.removeItem(key);
  for (const message of history.messages) if (message.imageUri) removeStoredPhoto(message.imageUri);
  if (history.draft?.photoUri) removeStoredPhoto(history.draft.photoUri);
}
