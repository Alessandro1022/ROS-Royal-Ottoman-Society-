import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { AppError } from './errors';
import { newId } from './ids';
import { supabase, type Bucket, BUCKETS } from './supabase';

export interface PreparedImage {
  uri: string;
  width: number;
  height: number;
}

export type ImageSource = 'library' | 'camera';

/**
 * Låter användaren välja eller fotografera en bild.
 * Returnerar null om användaren avbryter.
 */
export async function pickImage(source: ImageSource, options: { square?: boolean } = {}): Promise<ImagePicker.ImagePickerAsset | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new AppError('chat.permissionCamera');
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsEditing: options.square ?? false,
      aspect: options.square ? [1, 1] : undefined,
    });
    return result.canceled ? null : result.assets[0] ?? null;
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new AppError('chat.permissionPhotos');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsEditing: options.square ?? false,
    aspect: options.square ? [1, 1] : undefined,
  });
  return result.canceled ? null : result.assets[0] ?? null;
}

/**
 * Skalar ner och komprimerar till JPEG. Håller nere lagring och datatrafik
 * (en bild landar normalt på 150–400 kB).
 */
export async function prepareImage(uri: string, maxSide = 1600, compress = 0.72): Promise<PreparedImage> {
  const context = ImageManipulator.manipulate(uri);
  const original = await context.renderAsync();
  const longest = Math.max(original.width, original.height);

  let rendered = original;
  if (longest > maxSide) {
    const resize = original.width >= original.height ? { width: maxSide, height: null } : { width: null, height: maxSide };
    rendered = await ImageManipulator.manipulate(original).resize(resize).renderAsync();
  }

  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/**
 * Läser bildens bytes. I mobilen är det en lokal fil; i webbläsaren är det
 * en blob:- eller data:-adress, som fetch kan läsa direkt.
 */
async function readBytes(localUri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') {
    const response = await fetch(localUri);
    if (!response.ok) throw new Error('image_read_failed');
    return response.arrayBuffer();
  }
  return new File(localUri).arrayBuffer();
}

/** Laddar upp en lokal fil och returnerar sökvägen i bucketen. */
export async function uploadImage(bucket: Bucket, folder: string, localUri: string, fileId: string = newId()): Promise<string> {
  const path = `${folder}/${fileId}.jpg`;
  const bytes = await readBytes(localUri);
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType: 'image/jpeg',
    upsert: false,
    cacheControl: '31536000',
  });
  if (error) throw error;
  return path;
}

export async function removeFiles(bucket: Bucket, paths: (string | null | undefined)[]): Promise<void> {
  const valid = paths.filter((p): p is string => !!p);
  if (valid.length === 0) return;
  const { error } = await supabase.storage.from(bucket).remove(valid);
  if (error) throw error;
}

export function publicAvatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(BUCKETS.avatars).getPublicUrl(path).data.publicUrl;
}

export const SIGNED_URL_TTL_SECONDS = 60 * 60;

export async function createSignedUrl(bucket: Bucket, path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) throw error ?? new Error('signed_url_failed');
  return data.signedUrl;
}
