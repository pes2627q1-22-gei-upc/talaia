import { createDb } from '@talaia/db';
import { createOpenMeteoClient } from '@talaia/index';

import { createDatabaseAlertesStore } from './alertes/alertesRepository';
import { createApp } from './app';
import { loadEnv } from './config/env';
import { createConstellacionsRepository } from './catalegConstellacions/constellacionsRepository';
import { createCatalegConstellacionsService } from './catalegConstellacions/constellacionsService';
import { createEsdevenimentsRepository } from './esdeveniments/esdevenimentsRepository';
import { createUbicacioRepository } from './esdeveniments/ubicacioRepository';
import {
  createEsdevenimentsService,
  createObservationEventsService,
} from './esdeveniments/esdevenimentsService';
import { createEsdevenimentsAdminRepository } from './esdeveniments/esdevenimentsAdminRepository';
import { createEsdevenimentsAdminService } from './esdeveniments/esdevenimentsAdminService';
import { createFavoritsRepository } from './favorits/favoritsRepository';
import { createFavoritsService } from './favorits/favoritsService';
import { createBreakdownService } from './index/breakdownService';
import { createMiradorsRepository } from './miradors/miradorsRepository';
import { createMiradorsService } from './miradors/miradorsService';
import { createMobilicatRoutesClient, MOBILICAT_ROUTES_TIMEOUT_MS } from './mobilicat/routesClient';
import { createRutesService } from './mobilicat/rutesService';
import type { RutesService } from './mobilicat/rutesService';
import { createModeracioRepository } from './moderacio/moderacioRepository';
import { createModeracioService } from './moderacio/moderacioService';
import { createPropostesRepository } from './punts/propostesRepository';
import { createPropostesService } from './punts/propostesService';
import { createPuntsAdminRepository } from './punts/puntsAdminRepository';
import { createPuntsAdminService } from './punts/puntsAdminService';
import { createPlansRepository } from './plans/plansRepository';
import { createPlansService } from './plans/plansService';
import { createXatPlaRepository } from './plans/xatPlaRepository';
import { createXatPlaService } from './plans/xatPlaService';
import { createObservacionsRepository } from './observacions/observacionsRepository';
import { createObservacionsService } from './observacions/observacionsService';
import { createFotosPuntRepository } from './fotosPunt/fotosPuntRepository';
import { createFotosPuntService } from './fotosPunt/fotosPuntService';
import {
  BUCKET_FOTOS_PUNTS,
  BUCKET_OBSERVACIONS,
  createStorageGateway,
} from './observacions/storageGateway';
import { createPuntsRepository } from './punts/puntsRepository';
import { createDefaultPuntsService } from './punts/puntsService';
import { ambMemoria } from './recomanacions/recomanacionsMemoria';
import { createRecomanacionsRepository } from './recomanacions/recomanacionsRepository';
import { createRecomanacionsService } from './recomanacions/recomanacionsService';
import { createDatabaseProfileStore } from './services/profileService';
import { createDatabasePushDeviceStore } from './services/pushDeviceService';
import { createCalendariRepository } from './visibilitat/calendariRepository';
import { createSqmRepository } from './visibilitat/sqmRepository';
import { createVisibilitatService } from './visibilitat/visibilitatService';
import { createTrofeusConsultaService } from './trofeus/trofeusConsultaService';
import { createInsigniesConsultaService } from './trofeus/insigniesConsultaService';

const env = loadEnv();

let punts;
let catalegConstellacions;
let breakdown;
let recomanacions;
let puntsAdmin;
let profileStore;
let alertes;
let dispositius;
let esdeveniments;
let esdevenimentsAdmin;
let favorits;
let miradors;
let rutes: RutesService | undefined;
let plans;
let xatPla;
let observacions;
let trofeus;
let insignies;
let observationEvents;
let propostes;
let moderacio;
let fotosPunt;
let sqm;
let calendari;
// Fotos privades (ADR-0039), un gateway per bucket: les dels registres i les dels punts, pendents
// de moderació (TG-216). Sense la clau, avisa i les fotos responen 503.
const storageDe = (bucket: typeof BUCKET_OBSERVACIONS | typeof BUCKET_FOTOS_PUNTS) =>
  createStorageGateway({
    supabaseUrl: env.SUPABASE_URL,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    bucket,
  });
const storage = storageDe(BUCKET_OBSERVACIONS);
const fotosPuntsStorage = storageDe(BUCKET_FOTOS_PUNTS);

if (env.DATABASE_URL) {
  // Un sol pool per a tota l'API.
  // Per sota del timeout de 15 s de l'app: la ruta respon un error abans que l'app talli.
  const db = createDb(env.DATABASE_URL, {
    max: 5,
    connectionTimeoutMillis: 5_000,
    queryTimeoutMillis: 8_000,
  });
  const puntsRepository = createPuntsRepository(db);
  catalegConstellacions = createCatalegConstellacionsService(createConstellacionsRepository(db));
  punts = createDefaultPuntsService(puntsRepository);
  const recomanacionsRepository = ambMemoria(createRecomanacionsRepository(db));
  // Cada canvi de l'administració descarta el document del mapa (TG-174) i el catàleg de les
  // recomanacions (TG-224).
  const puntsMapa = punts;
  const mapa = {
    invalidateMapDocument() {
      puntsMapa.invalidateMapDocument();
      recomanacionsRepository.invalida();
    },
  };
  puntsAdmin = createPuntsAdminService(createPuntsAdminRepository(db), { mapa });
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
    recomanacionsRepository,
    undefined,
    esdevenimentsRepository,
  );
  profileStore = createDatabaseProfileStore(db, { storage, fotosPuntsStorage });
  alertes = createDatabaseAlertesStore(db);
  dispositius = createDatabasePushDeviceStore(db);
  esdeveniments = createEsdevenimentsService(esdevenimentsRepository, createUbicacioRepository(db));
  observationEvents = createObservationEventsService(esdevenimentsRepository);
  esdevenimentsAdmin = createEsdevenimentsAdminService(createEsdevenimentsAdminRepository(db));
  favorits = createFavoritsService(createFavoritsRepository(db));
  miradors = createMiradorsService(createMiradorsRepository(db));
  plans = createPlansService(createPlansRepository(db));
  // Les quotes del xat són en memòria: un sol servei per a tota l'API (ADR-0044).
  xatPla = createXatPlaService(createXatPlaRepository(db));
  // Un punt proposat és `PENDENT`: no surt al mapa i no cal descartar-ne el document.
  propostes = createPropostesService(createPropostesRepository(db));
  // Aprovar un punt el publica: descarta el document del mapa, com l'administració.
  moderacio = createModeracioService(createModeracioRepository(db), {
    mapa,
    fotos: fotosPuntsStorage,
  });
  observacions = createObservacionsService(createObservacionsRepository(db), storage);
  trofeus = createTrofeusConsultaService(db);
  insignies = createInsigniesConsultaService(db);
  fotosPunt = createFotosPuntService(createFotosPuntRepository(db), fotosPuntsStorage);
  sqm = createSqmRepository(db);
  calendari = createCalendariRepository(db);
} else {
  console.warn(
    'Avís: sense DATABASE_URL. /api/v1/health funciona, però /api/v1/punts (GET i POST), /api/v1/punts/{id}, /api/v1/punts/{id}/index, /api/v1/punts/{id}/rutes, /api/v1/punts/{id}/fotos, /api/v1/recomanacions, /api/v1/perfil (i /perfil/dispositius i /perfil/miradors), /api/v1/admin, /api/v1/alertes, /api/v1/favorits, /api/v1/plans, /api/v1/observacions i /api/v1/esdeveniments responen 503. /api/v1/visibilitat funciona amb la foscor estimada (sense la pluja d’estels ni l’eclipsi).',
  );
}

// No necessita la base de dades: sense, la foscor de qualsevol ubicació és estimada (ADR-0031).
// Timeout de 5 s: la resposta ha d'arribar en menys de 3 s (HU05), però una d'Open-Meteo lenta és
// millor que un error.
const visibilitat = createVisibilitatService({
  meteo: createOpenMeteoClient({ baseUrl: env.OPEN_METEO_BASE_URL, timeoutMs: 5_000 }),
  sqmProper: sqm?.sqmProper,
  esdevenimentsActius: calendari?.esdevenimentsActius,
});

createApp({
  catalegConstellacions,
  punts,
  breakdown,
  recomanacions,
  puntsAdmin,
  visibilitat,
  profileStore,
  alertes,
  dispositius,
  esdeveniments,
  observationEvents,
  esdevenimentsAdmin,
  favorits,
  miradors,
  rutes,
  plans,
  xatPla,
  observacions,
  trofeus,
  insignies,
  propostes,
  moderacio,
  fotosPunt,
}).listen(env.API_PORT, (error) => {
  if (error) throw error;
  console.log(`Talaia API a http://localhost:${env.API_PORT}/api/v1 (docs: /api/v1/docs)`);
});
