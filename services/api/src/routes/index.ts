import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';

import { version } from '../config/env';
import {
  createConstellacionsService,
  type ConstellacionsService,
} from '../constellacions/constellacionsService';
import type { AlertesStore } from '../alertes/alertesRepository';
import type { CatalegConstellacionsService } from '../catalegConstellacions/constellacionsService';
import type {
  EsdevenimentsService,
  ObservationEventsService,
} from '../esdeveniments/esdevenimentsService';
import type { EsdevenimentsAdminService } from '../esdeveniments/esdevenimentsAdminService';
import type { FavoritsService } from '../favorits/favoritsService';
import type { FotosPuntService } from '../fotosPunt/fotosPuntService';
import type { BreakdownService } from '../index/breakdownService';
import type { MiradorsService } from '../miradors/miradorsService';
import { requireAuth, type JwksSource } from '../middleware/auth';
import { buildOpenApiDocument } from '../openapi';
import type { ModeracioService } from '../moderacio/moderacioService';
import type { PuntsAdminService } from '../punts/puntsAdminService';
import type { ObservacionsService } from '../observacions/observacionsService';
import type { PlansService } from '../plans/plansService';
import type { XatPlaService } from '../plans/xatPlaService';
import type { PropostesService } from '../punts/propostesService';
import type { PuntsService } from '../punts/puntsService';
import type { RecomanacionsService } from '../recomanacions/recomanacionsService';
import type { RutesService } from '../mobilicat/rutesService';
import type { ProfileStore } from '../services/profileService';
import type { PushDeviceStore } from '../services/pushDeviceService';
import type { VisibilitatService } from '../visibilitat/visibilitatService';
import type { TrofeusConsultaService } from '../trofeus/trofeusConsultaService';
import type { InsigniesConsultaService } from '../trofeus/insigniesConsultaService';
import { createInsigniesRouter } from './insignies';
import { createAdminRouter } from './admin';
import { createAlertesRouter } from './alertes';
import { createAuthRouter } from './auth';
import { createConstellacionsRouter } from './constellacions';
import { createConstellacionsVisiblesRouter } from './constellacionsVisibles';
import { createDispositiusRouter } from './dispositius';
import { createEsdevenimentsRouter } from './esdeveniments';
import './esdeveniments.contract';
import { createFavoritsRouter } from './favorits';
import { createFotosPuntRouter } from './fotosPunt';
import { healthRouter } from './health';
import { createMiradorsRouter } from './miradors';
import { createObservacionsRouter } from './observacions';
import { createPlansRouter } from './plans';
import { createPuntIndexRouter } from './puntIndex';
import { createPropostesRouter } from './propostes';
import { createPuntsRouter } from './punts';
import { createRecomanacionsRouter } from './recomanacions';
import { createRutesRouter } from './rutes';
import { createVisibilitatRouter } from './visibilitat';
import { createTrofeusRouter } from './trofeus';
import { createXatPlaRouter } from './xatPla';

/**
 * Dependències dels routers. Sense `punts`, `breakdown`, `favorits` o `plans` (no hi ha `DATABASE_URL`), les
 * seves rutes responen 503.
 */
export type ApiDeps = {
  catalegConstellacions?: CatalegConstellacionsService;
  punts?: PuntsService;
  /** `GET /punts/{id}/index` (TG-104). */
  breakdown?: BreakdownService;
  recomanacions?: RecomanacionsService;
  /** `/admin/punts` (TG-174): ha de descartar el document del mapa de `punts` a cada canvi. */
  puntsAdmin?: PuntsAdminService;
  /** `GET /visibilitat` (TG-130): l'índex d'una ubicació qualsevol, calculat al moment. Sense, 503. */
  visibilitat?: VisibilitatService;
  supabaseUrl?: string;
  jwks?: JwksSource;
  profileStore?: ProfileStore;
  /** `POST`, `GET`, `PATCH` i `DELETE /alertes` (TG-145, TG-147, TG-150). */
  alertes?: AlertesStore;
  /** Expo push tokens (`/perfil/dispositius`, TG-152). */
  dispositius?: PushDeviceStore;
  esdeveniments?: EsdevenimentsService;
  esdevenimentsAdmin?: EsdevenimentsAdminService;
  apropApiKey?: string;
  /** `POST`, `GET` i `DELETE /favorits` (TG-169). */
  favorits?: FavoritsService;
  /** `POST`, `GET`, `PATCH` i `DELETE /perfil/miradors` (TG-309): miradors personals. */
  miradors?: MiradorsService;
  /** `GET /punts/{id}/rutes` (TG-135). */
  rutes?: RutesService;
  /** `POST` i `GET /plans` (TG-156). */
  plans?: PlansService;
  /** Codi, participants i missatges d'un pla (`/plans/unir-se` i `/plans/{id}/…`, TG-302). */
  xatPla?: XatPlaService;
  /** `POST` i `GET /observacions` (TG-200): registres d'observació amb fotos privades. */
  observacions?: ObservacionsService;
  observationEvents?: ObservationEventsService;
  trofeus?: TrofeusConsultaService;
  insignies?: InsigniesConsultaService;
  /** `GET /constellacions/visibles` (TG-209). Càlcul pur: sense, se'n crea un. */
  constellacions?: ConstellacionsService;
  /** `POST /punts`: proposar un punt (TG-214). */
  propostes?: PropostesService;
  /** `/admin/moderacio` (TG-220): ha de descartar el document del mapa de `punts` en aprovar. */
  moderacio?: ModeracioService;
  /** `GET` i `POST /punts/{id}/fotos` (TG-218, TG-216): galeria de les aprovades i pujada de fotos. */
  fotosPunt?: FotosPuntService;
};

/** Router de `/api/v1`: un router per recurs (punts, recomanacions, visibilitat, esdeveniments…). */
export function createApiRouter({
  catalegConstellacions,
  punts,
  breakdown,
  recomanacions,
  puntsAdmin,
  visibilitat,
  supabaseUrl,
  jwks,
  profileStore,
  alertes,
  dispositius,
  esdeveniments,
  esdevenimentsAdmin,
  apropApiKey,
  favorits,
  miradors,
  rutes,
  plans,
  xatPla,
  observacions,
  observationEvents,
  trofeus,
  insignies,
  constellacions = createConstellacionsService(),
  propostes,
  moderacio,
  fotosPunt,
}: ApiDeps & { profileStore: ProfileStore; alertes: AlertesStore }): Router {
  const router = Router();
  // Un sol middleware per a totes les rutes d'usuari (JWT vàlid i compte no bloquejat).
  const requireUser = requireAuth({
    supabaseUrl,
    jwks,
    accountStatus: (authUserId) => profileStore.getAccountStatus(authUserId),
  });

  router.use('/health', healthRouter);
  router.use('/punts', createPuntsRouter(punts));
  // Només `POST /`, amb `requireUser` a la ruta: els `GET` de `/punts` continuen sent públics.
  router.use('/punts', createPropostesRouter({ requireUser, service: propostes }));
  router.use('/punts', createPuntIndexRouter(breakdown));
  router.use('/punts', createRutesRouter(rutes, requireUser));
  router.use('/punts', createFotosPuntRouter({ requireUser, service: fotosPunt }));
  router.use('/recomanacions', createRecomanacionsRouter(recomanacions));
  router.use('/visibilitat', createVisibilitatRouter(visibilitat));
  router.use('/constellacions/visibles', createConstellacionsVisiblesRouter(constellacions));
  router.use('/constellacions', createConstellacionsRouter(catalegConstellacions));
  router.use(
    '/esdeveniments',
    createEsdevenimentsRouter(esdeveniments, apropApiKey, { supabaseUrl, jwks }),
  );
  // Totes les rutes d'usuari passen pel mateix `requireUser` (403 `account_blocked`, TG-177).
  router.use(createAuthRouter({ requireUser, profileStore }));
  router.use(createDispositiusRouter({ requireUser, store: dispositius }));
  router.use(
    '/admin',
    createAdminRouter({ requireUser, profileStore, puntsAdmin, esdevenimentsAdmin, moderacio }),
  );
  router.use('/alertes', createAlertesRouter({ requireUser, store: alertes }));
  router.use('/favorits', createFavoritsRouter({ requireUser, service: favorits }));
  router.use('/perfil/miradors', createMiradorsRouter({ requireUser, service: miradors }));
  // Abans del de `/plans`, que posa `requireUser` a tot el router: el xat el porta a cada ruta, i
  // si anés després, les seves peticions validarien el JWT dues vegades.
  router.use('/plans', createXatPlaRouter({ requireUser, service: xatPla }));
  router.use('/plans', createPlansRouter({ requireUser, service: plans }));
  router.use('/trofeus', createTrofeusRouter({ requireUser, service: trofeus }));
  router.use('/insignies', createInsigniesRouter({ requireUser, service: insignies }));
  router.use(
    '/observacions',
    createObservacionsRouter({ requireUser, service: observacions, observationEvents }),
  );

  // Es genera quan ja s'han importat tots els routers, que són els que registren les rutes.
  const openapi = buildOpenApiDocument(version);
  router.get('/openapi.json', (_req, res) => {
    res.json(openapi);
  });
  router.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));

  return router;
}
