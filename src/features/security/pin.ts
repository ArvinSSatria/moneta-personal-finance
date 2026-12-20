import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'moneta_app_pin_v1';
type PinRecord = { salt: string; digest: string };

export function validPin(pin: string): boolean { return /^\d{4,6}$/.test(pin); }
async function readRecord(): Promise<PinRecord | null> {
  if (Platform.OS === 'web') return null;
  const stored = await SecureStore.getItemAsync(KEY);
  if (!stored) return null;
  const record = JSON.parse(stored) as Partial<PinRecord>;
  if (typeof record.salt !== 'string' || typeof record.digest !== 'string') throw new Error('PIN data is invalid.');
  return record as PinRecord;
}
async function digest(salt: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}
export async function hasPin(): Promise<boolean> { return (await readRecord()) !== null; }
export async function verifyPin(pin: string): Promise<boolean> {
  const record = await readRecord();
  if (!record || !validPin(pin)) return false;
  return (await digest(record.salt, pin)) === record.digest;
}
export async function savePin(pin: string, currentPin?: string): Promise<void> {
  if (Platform.OS === 'web') throw new Error('App PIN is available on iPhone and Android.');
  if (!validPin(pin)) throw new Error('Use a 4–6 digit PIN.');
  const existing = await readRecord();
  if (existing && (!currentPin || !(await verifyPin(currentPin)))) throw new Error('Current PIN is incorrect.');
  const salt = Array.from(await Crypto.getRandomBytesAsync(16), (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY, JSON.stringify({ salt, digest: await digest(salt, pin) }));
}
export async function removePin(currentPin: string): Promise<void> {
  if (!(await verifyPin(currentPin))) throw new Error('Current PIN is incorrect.');
  await SecureStore.deleteItemAsync(KEY);
}
export async function clearPinForReset(): Promise<void> { if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(KEY); }
