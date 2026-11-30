import { createDb } from '@talaia/db';
import { createOpenMeteoClient } from '@talaia/index';

import { createDatabaseAlertesStore } from './alertes/alertesRepository';
import { createApp } from './app';
import { loadEnv } from './config/env';
import { createEsdevenimentsRepository } from './esdeveniments/esdevenimentsRepository';
import { createEsdevenimentsService } from './esdeveniments/esdevenimentsService';
import { createFavoritsRepository } from './favorits/favoritsRepository';
import { createFavoritsService } from './favorits/favoritsService';
import { createBreakdownService } from './index/breakdownService';
import { createMobilicatRoutesClient, MOBILICAT_ROUTES_TIMEOUT_MS } from './mobilicat/routesClient';
import { createRutesService } from './mobilicat/rutesService';
import type { RutesService } from './mobilicat/rutesService';
import { createPuntsAdminRepository } from './punts/puntsAdminRepository';
import { createPuntsAdminService } from './punts/puntsAdminService';
import { createPlansRepository } from './plans/plansRepository';
import { createPlansService } from './plans/plansService';
import { createObservacionsRepository } from './observacions/observacionsRepository';
import { createObservacionsService } from './observacions/observacionsService';
import { createFotosPuntRepository } from './fotosPunt/fotosPuntRepository';
import { createFotosPuntService } from './fotosPunt/fotosPuntService';
import {
  BUCKET_FOTOS_PUNTS,
  BUCKET_OBSERVACIONS,
  createSupabaseStorageGateway,
  unavailableStorage,
} from './observacions/storageGateway';
import { createPuntsRepository } from './punts/puntsRepository';
import { createDefaultPuntsService } from './punts/puntsService';
import { createRecomanacionsRepository } from './recomanacions/recomanacionsRepository';
import { createRecomanacionsService } from './recomanacions/recomanacionsService';
import { createDatabaseProfileStore } from './services/profileService';
import { createDatabasePushDeviceStore } from './services/pushDeviceService';
import { createSqmRepository } from './visibilitat/sqmRepository';
import { createVisibilitatService } from './visibilitat/visibilitatService';

const env = loadEnv();

let punts;
let breakdown;
let recomanacions;
let puntsAdmin;
let profileStore;
let alertes;
let dispositius;
let esdeveniments;
let favorits;
let rutes: RutesService | undefined;
let plans;
let observacions;
let fotosPunt;
let sqm;
// Fotos privades dels registres (ADR-0039). Sense la clau, les fotos responen 503 i un compte amb
// fotos no es pot esborrar; la resta de l'API funciona.
const storageDe = (bucket: typeof BUCKET_OBSERVACIONS | typeof BUCKET_FOTOS_PUNTS) =>
  env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseStorageGateway({
        supabaseUrl: env.SUPABASE_URL,
        serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
        bucket,
      })
    : unavailableStorage;
const storage = storageDe(BUCKET_OBSERVACIONS);
// Fotos dels punts, pendents de moderació (TG-216): el mateix mecanisme amb un bucket propi.
const fotosPuntsStorage = storageDe(BUCKET_FOTOS_PUNTS);
if (!env.SUPABASE_SERVICE_ROLE_KEY) {
  console.warn(
    'Avís: sense SUPABASE_SERVICE_ROLE_KEY. Les fotos de /api/v1/observacions i /api/v1/punts/{id}/fotos responen 503 storage_unavailable.',
  );
}

if (env.DATABASE_URL) {
  // Un sol pool per a tota l'API.
  // Per sota del timeout de 15 s de l'app: la ruta respon un error abans que l'app talli.
  const db = createDb(env.DATABASE_URL, {
    max: 5,
    connectionTimeoutMillis: 5_000,
    queryTimeoutMillis: 8_000,
  });
  const puntsRepository = createPuntsRepository(db);
  punts = createDefaultPuntsService(puntsRepository);
  // Cada canvi de l'administració descarta el document del mapa (TG-174).
  puntsAdmin = createPuntsAdminService(createPuntsAdminRepository(db), { mapa: punts });
  breakdown = createBreakdownService(puntsRepository);
  rutes = createRutesService(
    puntsRepository,
    createMobilicatRoutesClient({
      baseUrl: env.MOBILICAT_ROUTES_BASE_URL,
      timeoutMs: MOBILICAT_ROUTES_TIMEOUT_MS,
    }),
  );
  const esdevenimentsRepository = createEsdevenimentsRepository(db);
  recomanacions = createRecomanacionsService(
    createRecomanacionsRepository(db),
    undefined,
    esdevenimentsRepository,
  );
  profileStore = createDatabaseProfileStore(db, { storage, fotosPuntsStorage });
  alertes = createDatabaseAlertesStore(db);
  dispositius = createDatabasePushDeviceStore(db);
  esdeveniments = createEsdevenimentsService(esdevenimentsRepository);
  favorits = createFavoritsService(createFavoritsRepository(db));
  plans = createPlansService(createPlansRepository(db));
  observacions = createObservacionsService(createObservacionsRepository(db), storage);
  fotosPunt = createFotosPuntService(createFotosPuntRepository(db), fotosPuntsStorage);
  sqm = createSqmRepository(db);
} else {
  console.warn(
    'Avís: sense DATABASE_URL. /api/v1/health funciona, però /api/v1/punts, /api/v1/punts/{id}, /api/v1/punts/{id}/index, /api/v1/punts/{id}/rutes, /api/v1/punts/{id}/fotos, /api/v1/recomanacions, /api/v1/perfil (i /perfil/dispositius), /api/v1/admin, /api/v1/alertes, /api/v1/favorits, /api/v1/plans, /api/v1/observacions i /api/v1/esdeveniments responen 503. /api/v1/visibilitat funciona amb la foscor estimada.',
  );
}

// No necessita la base de dades: sense, la foscor de qualsevol ubicació és estimada (ADR-0031).
// Timeout de 5 s: la resposta ha d'arribar en menys de 3 s (HU05), però una d'Open-Meteo lenta és
// millor que un error.
const visibilitat = createVisibilitatService({
  meteo: createOpenMeteoClient({ baseUrl: env.OPEN_METEO_BASE_URL, timeoutMs: 5_000 }),
  sqmProper: sqm?.sqmProper,
});

createApp({
  punts,
  breakdown,
  recomanacions,
  puntsAdmin,
  visibilitat,
  profileStore,
  alertes,
  dispositius,
  esdeveniments,
  favorits,
  rutes,
  plans,
  observacions,
  fotosPunt,
}).listen(env.API_PORT, (error) => {
  if (error) throw error;
  console.log(`Talaia API a http://localhost:${env.API_PORT}/api/v1 (docs: /api/v1/docs)`);
});
