import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

const photosDirectory = new Directory(Paths.document, 'moneta-photos');

export async function pickPhoto(source: 'camera' | 'gallery'): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Camera permission is required to take a photo.');
  }
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  return result.canceled ? null : result.assets[0]?.uri ?? null;
}

export async function storePhoto(uri: string, copyStoredPhoto = false): Promise<string> {
  if (Platform.OS === 'web' || (uri.startsWith(photosDirectory.uri) && !copyStoredPhoto)) return uri;
  photosDirectory.create({ idempotent: true, intermediates: true });
  const extension = uri.match(/\.(jpe?g|png|heic|webp)(?:\?|$)/i)?.[1]?.toLowerCase() ?? 'jpg';
  const destination = new File(photosDirectory, `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`);
  await new File(uri).copy(destination);
  return destination.uri;
}

export function removeStoredPhoto(uri: string | null | undefined): void {
  if (!uri || Platform.OS === 'web' || !uri.startsWith(photosDirectory.uri)) return;
  try { new File(uri).delete(); } catch { /* The photo may already have been removed. */ }
}
