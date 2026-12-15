import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { getAuthClient } from '@/core/auth/supabase';

/** El límit dels buckets `observacions` i `fotos-punts` (ADR-0039). */
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/**
 * Una URL de pujada val 2 h (ADR-0039). Passat aquest marge, un reintent en demana una de nova
 * a l'API en lloc de reprovar un token que Storage ja no acceptarà.
 */
export const UPLOAD_TOKEN_TTL_MS = 110 * 60 * 1000;

export type PickedPhoto<T extends string> = { uri: string; tipus: T };

export type PickPhotoResult<T extends string> =
  | { status: 'ok'; photo: PickedPhoto<T> }
  | { status: 'canceled' | 'permission' | 'type' | 'tooLarge' };

/** Càmera o galeria, una sola imatge, amb el format i la mida que accepta el bucket. */
export async function pickPhoto<T extends string>(
  camera: boolean,
  types: readonly T[],
): Promise<PickPhotoResult<T>> {
  if (camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: 'permission' };
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.8,
    // A iOS, les fotos de la galeria són HEIC: «compatible» les dona en JPEG.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const result = camera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return { status: 'canceled' };
  const asset = result.assets[0];
  if (!asset || !types.includes(asset.mimeType as T)) return { status: 'type' };
  // A Android, una foto de la galeria (`content://`) pot arribar sense `fileSize`.
  const size = asset.fileSize ?? new File(asset.uri).size;
  if (size > MAX_PHOTO_BYTES) return { status: 'tooLarge' };
  return { status: 'ok', photo: { uri: asset.uri, tipus: asset.mimeType as T } };
}

/**
 * Puja el fitxer amb la URL signada que ha donat l'API (ADR-0039). Si l'objecte ja hi és (una
 * pujada anterior va arribar però se'n va perdre la resposta), compta com a feta: un reintent no
 * s'ha de quedar encallat en un 409 que no se'n va mai.
 */
export async function uploadPhoto(
  bucket: 'observacions' | 'fotos-punts',
  photo: PickedPhoto<string>,
  upload: { path: string; token: string },
): Promise<void> {
  const client = getAuthClient();
  if (!client) throw new Error('Storage unavailable');
  const data = await readPhoto(photo.uri);
  const { error } = await client.storage
    .from(bucket)
    .uploadToSignedUrl(upload.path, upload.token, data, { contentType: photo.tipus });
  if (error && !isAlreadyUploaded(error)) throw error;
}

/**
 * L'estat d'un error de Storage. Storage el posa a `statusCode` dins del cos (l'HTTP pot ser 400):
 * 409 «Duplicate», 413 massa gran, 415 tipus no acceptat. `undefined` si no és un error de Storage.
 */
export function storageStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object' || !('statusCode' in error)) return undefined;
  const { statusCode } = error as { statusCode?: unknown };
  const status = Number(statusCode);
  return Number.isInteger(status) ? status : undefined;
}

export function isAlreadyUploaded(error: unknown): boolean {
  return storageStatus(error) === 409 || (error as { status?: unknown } | null)?.status === 409;
}

/**
 * Llegeix la foto amb expo-file-system, que entén `file://` i `content://`. A Android, `fetch`
 * d'aquestes URI pot respondre `status` 0 amb el text «File not found» com a cos: per això es
 * comprova que els primers bytes siguin d'una imatge.
 */
async function readPhoto(uri: string): Promise<ArrayBuffer> {
  const data = await new File(uri).arrayBuffer();
  if (!isImage(new Uint8Array(data, 0, Math.min(data.byteLength, 12)))) {
    throw new Error('Photo unavailable');
  }
  return data;
}

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

/** JPEG, PNG, WebP o HEIC (els formats dels buckets), pels primers bytes del fitxer. */
export function isImage(bytes: Uint8Array): boolean {
  return (
    (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    ascii(bytes, 0, 4) === '\x89PNG' ||
    (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') ||
    ascii(bytes, 4, 8) === 'ftyp'
  );
}
