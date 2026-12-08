import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Platform } from 'react-native';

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
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const result = camera
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return { status: 'canceled' };
  const asset = result.assets[0];
  if (!asset || !types.includes(asset.mimeType as T)) return { status: 'type' };
  // A Android, una foto de la galeria (`content://`) pot arribar sense `fileSize`.
  let size = asset.fileSize;
  if (size == null) {
    size = (await readPhoto(asset.uri)).byteLength;
  }
  if (size > MAX_PHOTO_BYTES) return { status: 'tooLarge' };
  return { status: 'ok', photo: { uri: asset.uri, tipus: asset.mimeType as T } };
}

/** Full d'accions a iOS i diàleg a Android: «Càmera», «Galeria» o cancel·lar. */
export function choosePhotoSource(
  labels: { title: string; camera: string; gallery: string; cancel: string },
  onPick: (camera: boolean) => void,
) {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [labels.camera, labels.gallery, labels.cancel], cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) onPick(true);
        else if (index === 1) onPick(false);
      },
    );
  } else {
    Alert.alert(
      labels.title,
      undefined,
      [
        { text: labels.camera, onPress: () => onPick(true) },
        { text: labels.gallery, onPress: () => onPick(false) },
        { text: labels.cancel, style: 'cancel' },
      ],
      { cancelable: true },
    );
  }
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

/** Storage respon «Duplicate» amb un `statusCode` 409 dins del cos (l'HTTP pot ser 400). */
export function isAlreadyUploaded(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { status, statusCode } = error as { status?: unknown; statusCode?: unknown };
  return status === 409 || statusCode === '409';
}

/**
 * Llegeix un fitxer local (`file://` o `content://`). A Android, `fetch` d'un fitxer local respon
 * amb `status` 0 i `ok` fals encara que el llegeixi bé: per això es comprova que hi hagi bytes.
 */
async function readPhoto(uri: string): Promise<ArrayBuffer> {
  const response = await fetch(uri);
  const data = await response.arrayBuffer();
  if (data.byteLength === 0) throw new Error(`Photo unavailable (status ${response.status})`);
  return data;
}
