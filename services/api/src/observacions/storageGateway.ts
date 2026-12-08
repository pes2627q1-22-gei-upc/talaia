import { StorageClient } from '@supabase/storage-js';

import { ApiError } from '../middleware/errors';

/** Bucket privat de les fotos dels registres (migració `crea_registres_observacio`, ADR-0039). */
export const BUCKET_OBSERVACIONS = 'observacions';
/** Bucket privat de les fotos dels punts, pendents de moderació (migració `crea_fotos_punt`, TG-216). */
export const BUCKET_FOTOS_PUNTS = 'fotos-punts';

/** Durada de les URL de lectura (ADR-0039). La de pujada la fixa Supabase: 2 h. */
export const SIGNED_URL_SECONDS = 60 * 60;
export const UPLOAD_URL_MS = 2 * 60 * 60 * 1000;

/** Supabase no deixa esborrar més de 1000 objectes per petició. */
const REMOVE_BATCH = 1000;

/**
 * Accés a un bucket de Supabase Storage amb la clau `service_role` (ADR-0039), darrere d'una
 * interfície perquè els tests no toquin Supabase. N'hi ha una instància per bucket. Qualsevol error de Storage és un 503 `storage_unavailable`.
 */
export type StorageGateway = {
  /** Un token de pujada per a cada camí, en el mateix ordre (`uploadToSignedUrl` a l'app). */
  signedUploadUrls(paths: string[]): Promise<{ path: string; token: string }[]>;
  /** URL de lectura d'1 h; `null` per als camins que no tenen fitxer. */
  signedUrls(paths: string[]): Promise<Map<string, string | null>>;
  /** Esborra els objectes; un camí que ja no hi és no és cap error. */
  remove(paths: string[]): Promise<void>;
};

export const storageUnavailable = () =>
  new ApiError(503, 'storage_unavailable', 'Ara mateix no es poden desar ni llegir les fotos');

/** Sense `SUPABASE_SERVICE_ROLE_KEY`: totes les operacions responen 503 `storage_unavailable`. */
export const unavailableStorage: StorageGateway = {
  // Sense cap camí no cal Storage: un registre sense fotos es pot crear i llegir igualment.
  signedUploadUrls: async (paths) => (paths.length ? Promise.reject(storageUnavailable()) : []),
  signedUrls: async (paths) =>
    paths.length ? Promise.reject(storageUnavailable()) : new Map<string, string | null>(),
  remove: async (paths) => (paths.length ? Promise.reject(storageUnavailable()) : undefined),
};

function fail(context: string, error: unknown): never {
  console.error(`[storage] ${context}`, error);
  throw storageUnavailable();
}

export function createSupabaseStorageGateway({
  supabaseUrl,
  serviceRoleKey,
  bucket: bucketId,
}: {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: typeof BUCKET_OBSERVACIONS | typeof BUCKET_FOTOS_PUNTS;
}): StorageGateway {
  const client = new StorageClient(`${supabaseUrl.replace(/\/$/, '')}/storage/v1`, {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  });
  const bucket = () => client.from(bucketId);

  return {
    async signedUploadUrls(paths) {
      if (paths.length === 0) return [];
      return Promise.all(
        paths.map(async (path) => {
          const { data, error } = await bucket().createSignedUploadUrl(path);
          if (error || !data) fail(`no s'ha pogut signar la pujada de ${path}`, error);
          return { path: data.path, token: data.token };
        }),
      );
    },

    async signedUrls(paths) {
      const urls = new Map<string, string | null>();
      if (paths.length === 0) return urls;
      const { data, error } = await bucket().createSignedUrls(paths, SIGNED_URL_SECONDS);
      if (error || !data) fail("no s'han pogut signar les fotos", error);
      for (const item of data) {
        if (item.path) urls.set(item.path, item.error ? null : item.signedUrl);
      }
      return urls;
    },

    async remove(paths) {
      for (let i = 0; i < paths.length; i += REMOVE_BATCH) {
        const { error } = await bucket().remove(paths.slice(i, i + REMOVE_BATCH));
        if (error) fail("no s'han pogut esborrar les fotos", error);
      }
    },
  };
}

/**
 * El gateway de l'API: el de Supabase amb la clau `service_role` o, sense, `unavailableStorage`
 * (les fotos responen 503 i un compte amb fotos no es pot esborrar; la resta de l'API funciona).
 */
export function createStorageGateway({
  supabaseUrl,
  serviceRoleKey,
  bucket,
  warn = console.warn,
}: {
  supabaseUrl: string;
  serviceRoleKey: string | undefined;
  bucket: typeof BUCKET_OBSERVACIONS | typeof BUCKET_FOTOS_PUNTS;
  warn?: (message: string) => void;
}): StorageGateway {
  if (serviceRoleKey) return createSupabaseStorageGateway({ supabaseUrl, serviceRoleKey, bucket });
  warn(
    `Avís: sense SUPABASE_SERVICE_ROLE_KEY. Les fotos del bucket ${bucket} responen 503 storage_unavailable.`,
  );
  return unavailableStorage;
}
