import {
  MAX_MIRADORS_PERSONALS,
  MAX_NOM_MIRADOR,
  type MiradorPersonal,
  type MiradorPersonalCanvis,
  type MiradorPersonalNou,
} from '@talaia/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';

import type { AuthenticatedRequest } from '../middleware/auth';
import { ApiError } from '../middleware/errors';
import type { MiradorsService } from '../miradors/miradorsService';
import { registry } from '../openapi';
import { MATEIX_LLOC_M } from '../punts/puntsAdminRepository';
import { MARGE_M } from '../visibilitat/catalunya';
import { ERRORS_AUTH, errorResponse, profileNotFound } from './auth';
import { numeroAmb } from './query';

export type MiradorsRouterOptions = {
  /** `requireAuth` amb `accountStatus`: JWT vàlid i compte no bloquejat (`routes/index.ts`). */
  requireUser: RequestHandler;
  /** Sense `DATABASE_URL` no n'hi ha, i les rutes responen 503 `database_unavailable`. */
  service?: MiradorsService;
};

const numero = numeroAmb(z.number);

const NomSchema = z
  .string({ error: 'nom ha de ser un text' })
  .trim()
  .min(1, { error: 'nom no pot ser buit' })
  .max(MAX_NOM_MIRADOR, { error: `nom pot tenir com a molt ${MAX_NOM_MIRADOR} caràcters` })
  // Postgres no desa el caràcter nul en un `text`: sense això, 503 en lloc de 400.
  .refine((nom) => !nom.includes('\u0000'), { error: 'nom no pot tenir el caràcter nul' })
  .meta({
    description: `D’1 a ${MAX_NOM_MIRADOR} caràcters, sense els espais dels extrems. No n’hi pot haver dos d’iguals (sense mirar majúscules).`,
    example: 'Turó de casa',
  });

/**
 * HU51: el nom i la ubicació del full de «Calcula l'índex aquí». Estricte: un camp de més (per
 * exemple un `perfilId`) és un 400. L'usuari surt sempre del JWT. El rang de `lat` i `lon` és el
 * de WGS84, com a `GET /visibilitat`, i Catalunya la mira el servei (422).
 */
const MiradorPersonalNouSchema: z.ZodType<MiradorPersonalNou> = z
  .strictObject({
    nom: NomSchema,
    lat: numero('lat ha de ser un número entre -90 i 90', { min: -90, max: 90 }).meta({
      description: 'Graus WGS84, dins de Catalunya',
      example: 41.6422,
    }),
    lon: numero('lon ha de ser un número entre -180 i 180', { min: -180, max: 180 }).meta({
      description: 'Graus WGS84, dins de Catalunya',
      example: 2.0187,
    }),
  })
  .meta({ id: 'MiradorPersonalNou' });

/** Només el nom: un mirador no es mou (per moure'l, s'esborra i se'n desa un altre). */
const MiradorPersonalCanvisSchema: z.ZodType<MiradorPersonalCanvis> = z
  .strictObject({ nom: NomSchema })
  .meta({ id: 'MiradorPersonalCanvis' });

const MiradorParamsSchema = z.object({
  id: z.uuid({ error: 'id ha de ser un UUID' }).meta({ description: 'L’`id` del mirador' }),
});

const MiradorPersonalSchema: z.ZodType<MiradorPersonal> = z
  .object({
    id: z.string().meta({ description: 'El de `PATCH` i `DELETE /perfil/miradors/{id}`' }),
    nom: z.string(),
    lat: z.number(),
    lon: z.number(),
    dataCreacio: z.iso.datetime().meta({ description: 'Quan es va desar' }),
    dataActualitzacio: z.iso
      .datetime()
      .meta({ description: 'L’últim canvi de nom (igual que `dataCreacio` si no n’hi ha cap)' }),
  })
  .meta({ id: 'MiradorPersonal' });

const NO_PROFILE = '`profile_not_found`: l’usuari encara no té perfil (cal `POST /perfil`)';
const NOT_FOUND = `\`viewpoint_not_found\`: l’usuari no té cap mirador amb aquest \`id\` (tampoc si és d’un altre usuari); ${NO_PROFILE}`;
const PRIVAT =
  'Privat: només el veu qui l’ha creat, no passa per moderació i no surt a `/punts` ni a `/recomanacions` (proposar-lo a la comunitat és `POST /punts`, HU28).';

registry.registerPath({
  method: 'post',
  path: '/perfil/miradors',
  tags: ['Miradors'],
  security: [{ BearerSupabase: [] }],
  summary: 'Desa una ubicació com a mirador personal de l’usuari autenticat (HU51)',
  description: `${PRIVAT} Ha de ser dins de Catalunya (límit de l’ICGC amb ${MARGE_M / 1000} km de marge, el mateix de \`GET /visibilitat\`). Com a molt ${MAX_MIRADORS_PERSONALS} per usuari, cap amb el mateix nom ni a ${MATEIX_LLOC_M} m o menys d’un altre seu.`,
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: MiradorPersonalNouSchema } },
    },
  },
  responses: {
    201: {
      description: 'El mirador desat',
      content: { 'application/json': { schema: MiradorPersonalSchema } },
    },
    400: errorResponse(
      '`validation_error`: el cos no és vàlid (camp desconegut, nom buit o massa llarg, `lat` o `lon` fora de rang)',
    ),
    404: errorResponse(NO_PROFILE),
    409: errorResponse(
      `\`viewpoint_limit_reached\`: ja en té ${MAX_MIRADORS_PERSONALS}; \`viewpoint_name_taken\`: ja en té un amb el mateix nom; \`viewpoint_already_exists\`: ja en té un a ${MATEIX_LLOC_M} m o menys`,
    ),
    422: errorResponse(
      '`fora_de_catalunya`: la ubicació és fora de Catalunya (Andorra, la Catalunya Nord, el mar…)',
    ),
    ...ERRORS_AUTH,
  },
});

registry.registerPath({
  method: 'get',
  path: '/perfil/miradors',
  tags: ['Miradors'],
  security: [{ BearerSupabase: [] }],
  summary: 'Els miradors personals de l’usuari autenticat, els més nous primer (HU51)',
  description: `${PRIVAT} No porten índex: no són punts del catàleg i el worker no els calcula. L’app el demana a \`GET /visibilitat?lat=…&lon=…\` amb les coordenades de cada mirador. Els punts desats són a \`GET /favorits\`.`,
  responses: {
    200: {
      description: 'Els miradors (una llista buida si no en té cap)',
      content: { 'application/json': { schema: z.array(MiradorPersonalSchema) } },
    },
    404: errorResponse(NO_PROFILE),
    ...ERRORS_AUTH,
  },
});

registry.registerPath({
  method: 'patch',
  path: '/perfil/miradors/{id}',
  tags: ['Miradors'],
  security: [{ BearerSupabase: [] }],
  summary: 'Reanomena un mirador personal de l’usuari autenticat (HU51)',
  description:
    'Només es pot canviar el nom. Un mirador d’un altre usuari respon com un que no existeix.',
  request: {
    params: MiradorParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: MiradorPersonalCanvisSchema } },
    },
  },
  responses: {
    200: {
      description: 'El mirador amb el nom nou',
      content: { 'application/json': { schema: MiradorPersonalSchema } },
    },
    400: errorResponse('`validation_error`: l’`id` no és un UUID o el cos no és vàlid'),
    404: errorResponse(NOT_FOUND),
    409: errorResponse('`viewpoint_name_taken`: ja té un altre mirador amb aquest nom'),
    ...ERRORS_AUTH,
  },
});

registry.registerPath({
  method: 'delete',
  path: '/perfil/miradors/{id}',
  tags: ['Miradors'],
  security: [{ BearerSupabase: [] }],
  summary: 'Esborra un mirador personal de l’usuari autenticat (HU51)',
  description:
    'Desapareix de la llista i deixa lloc per a un altre (límit, nom i distància). Si té observacions (TG-321), no es perden: el mirador es queda amagat i `GET /observacions` el continua mostrant amb `mirador.esborrat: true`. Un mirador d’un altre usuari, o un que ja s’ha esborrat, respon 404 com un que no existeix: l’app pot prendre el 404 com a esborrat.',
  request: { params: MiradorParamsSchema },
  responses: {
    204: { description: 'El mirador s’ha esborrat' },
    400: errorResponse('`validation_error`: l’`id` no és un UUID'),
    404: errorResponse(NOT_FOUND),
    ...ERRORS_AUTH,
  },
});

/**
 * El perfil de l'usuari del JWT, que `requireUser` ha llegit per mirar si està bloquejat. Mai no
 * surt de la petició: cadascú només pot llegir i tocar els seus miradors (RNF06).
 */
function currentPerfilId(req: Request): string {
  const perfilId = (req as AuthenticatedRequest).account?.perfilId;
  if (!perfilId) throw profileNotFound();
  return perfilId;
}

const databaseUnavailable = () =>
  new ApiError(
    503,
    'database_unavailable',
    "L'API no té DATABASE_URL: els miradors no estan disponibles",
  );

/** `/api/v1/perfil/miradors` (HU51, TG-309): els miradors personals de l'usuari autenticat. */
export function createMiradorsRouter({ requireUser, service }: MiradorsRouterOptions): Router {
  const router = Router();
  router.use(requireUser);

  router.post('/', async (req, res) => {
    const nou = MiradorPersonalNouSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    const mirador = await service.create(perfilId, nou);
    // Dades personals: cap memòria cau (ni del mòbil ni d'un proxy) no les ha de desar.
    res.set('Cache-Control', 'no-store').status(201).json(mirador);
  });

  router.get('/', async (req, res) => {
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set('Cache-Control', 'no-store').json(await service.list(perfilId));
  });

  router.patch('/:id', async (req, res) => {
    const { id } = MiradorParamsSchema.parse(req.params);
    const canvis = MiradorPersonalCanvisSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set('Cache-Control', 'no-store').json(await service.rename(perfilId, id, canvis));
  });

  router.delete('/:id', async (req, res) => {
    const { id } = MiradorParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    await service.remove(perfilId, id);
    res.set('Cache-Control', 'no-store').status(204).end();
  });

  return router;
}
