import { z } from 'zod';
import packageJson from '../../package.json';

const EnvSchema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  // Opcional: sense ella l'API arrenca (amb un avís) i /punts respon 503. Buida compta com a absent.
  DATABASE_URL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .url({ protocol: /^postgres(ql)?$/, error: 'DATABASE_URL ha de ser una URL postgresql://' })
      .optional(),
  ),
  SUPABASE_URL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().url().default('http://127.0.0.1:54321'),
  ),
  // Clau `service_role` per signar les pujades i les lectures del bucket privat `observacions`
  // (TG-200, ADR-0039). Opcional: sense ella, les fotos responen 503 `storage_unavailable`. Secreta:
  // només l'API, mai l'app ni la web d'administració.
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .string()
      .min(20, 'SUPABASE_SERVICE_ROLE_KEY no sembla una clau de Supabase')
      .refine(
        (v) => !v.trimStart().startsWith('#'),
        'SUPABASE_SERVICE_ROLE_KEY no pot ser un comentari',
      )
      .optional(),
  ),
  // Previsió per a `GET /visibilitat` (TG-130), la mateixa font que el worker. Buida compta com a absent.
  OPEN_METEO_BASE_URL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.url().default('https://api.open-meteo.com/v1'),
  ),
  // URL base de les rutes de Mobilicat (TG-135), sense credencials.
  MOBILICAT_ROUTES_BASE_URL: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.url({ protocol: /^https?$/ }).default('https://api.mobili.cat'),
  ),
  APROP_API_KEY: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .string()
      .min(32, 'APROP_API_KEY ha de tenir almenys 32 caràcters')
      .refine((v) => !v.trimStart().startsWith('#'), 'APROP_API_KEY no pot ser un comentari')
      .optional(),
  ),
});

export type Env = z.infer<typeof EnvSchema>;

/** Valida les variables d'entorn a l'arrencada: si en falta o n'hi ha una de malament, no arrenca. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Variables d'entorn invàlides:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

// tsup l'inclou dins de dist/server.js: no es llegeix cap fitxer en temps d'execució.
export const version = packageJson.version;
