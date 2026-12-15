import { CATALUNYA, type PuntProposat, type PuntProposatNou } from '@talaia/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';

import type { AuthenticatedRequest } from '../middleware/auth';
import { ApiError } from '../middleware/errors';
import { registry } from '../openapi';
import { MAX_PROPOSTES_PENDENTS } from '../punts/propostesRepository';
import type { PropostesService } from '../punts/propostesService';
import { MATEIX_LLOC_M } from '../punts/puntsAdminRepository';
import { MARGE_M } from '../visibilitat/catalunya';
import { ERRORS_AUTH, errorResponse, profileNotFound } from './auth';

export type PropostesRouterOptions = {
  /** `requireAuth` amb `accountStatus`: JWT vàlid i compte no bloquejat (`routes/index.ts`). */
  requireUser: RequestHandler;
  /** Sense `DATABASE_URL` no n'hi ha, i la ruta respon 503 `database_unavailable`. */
  service?: PropostesService;
};

const text = (camp: string, max: number) =>
  z
    .string({ error: `${camp} ha de ser un text` })
    .trim()
    .min(1, { error: `${camp} no pot ser buit` })
    .max(max, { error: `${camp} pot tenir com a molt ${max} caràcters` });

/**
 * HU28: nom, municipi, descripció i ubicació. Estricte: un `estat`, un `origen` o un `creadorId` són
 * un 400, perquè el punt sempre és `COMUNITAT`, `PENDENT` i de l'usuari del JWT.
 */
const PuntProposatNouSchema: z.ZodType<PuntProposatNou> = z
  .strictObject({
    nom: text('nom', 100).meta({ example: 'Mirador de la Mola' }),
    municipi: text('municipi', 100).meta({ example: 'Matadepera' }),
    descripcio: text('descripcio', 1000).meta({ example: "Esplanada amb l'horitzó obert al sud." }),
    lat: z
      .number({ error: 'lat ha de ser un nombre' })
      .min(CATALUNYA.minLat)
      .max(CATALUNYA.maxLat)
      .meta({ description: 'Graus WGS84, dins de Catalunya', example: 41.6422 }),
    lon: z
      .number({ error: 'lon ha de ser un nombre' })
      .min(CATALUNYA.minLon)
      .max(CATALUNYA.maxLon)
      .meta({ description: 'Graus WGS84, dins de Catalunya', example: 2.0187 }),
  })
  .meta({ id: 'PuntProposatNou' });

const PuntProposatSchema: z.ZodType<PuntProposat> = z
  .object({
    id: z.string(),
    nom: z.string(),
    municipi: z.string(),
    descripcio: z.string(),
    lat: z.number(),
    lon: z.number(),
    estat: z.literal('PENDENT').meta({
      description: 'No surt a l’app (`/punts`, la fitxa, `/recomanacions`) fins que es modera',
    }),
    dataCreacio: z.iso.datetime(),
  })
  .meta({ id: 'PuntProposat' });

registry.registerPath({
  method: 'post',
  path: '/punts',
  tags: ['Punts'],
  security: [{ BearerSupabase: [] }],
  summary: 'Proposa un punt d’observació nou (HU28)',
  description: `El punt és de la comunitat i queda \`PENDENT\`: no surt a \`/punts\`, a la fitxa ni a \`/recomanacions\` fins que un moderador l’aprova. Per això la resposta no porta \`Location\`: \`GET /punts/{id}\` respondria 404. Ha de ser dins de Catalunya: primer la caixa (400) i després el límit de l’ICGC amb ${MARGE_M / 1000} km de marge (422). Com a molt ${MAX_PROPOSTES_PENDENTS} propostes pendents per usuari, cap a ${MATEIX_LLOC_M} m o menys d’una altra proposta pendent seva ni amb el mateix nom.`,
  request: {
    body: { required: true, content: { 'application/json': { schema: PuntProposatNouSchema } } },
  },
  responses: {
    201: {
      description: 'La proposta creada',
      content: { 'application/json': { schema: PuntProposatSchema } },
    },
    400: errorResponse(
      '`validation_error`: el cos no és vàlid (camp desconegut, o `lat` i `lon` fora de la caixa de Catalunya)',
    ),
    404: errorResponse('`profile_not_found`: l’usuari encara no té perfil (cal `POST /perfil`)'),
    409: errorResponse(
      `\`proposal_limit_reached\`: ja té ${MAX_PROPOSTES_PENDENTS} propostes pendents; \`proposal_already_exists\`: ja té una proposta pendent amb el mateix nom o a ${MATEIX_LLOC_M} m o menys`,
    ),
    422: errorResponse(
      '`fora_de_catalunya`: la ubicació és dins de la caixa però fora de Catalunya (Andorra, la Catalunya Nord, el mar…)',
    ),
    ...ERRORS_AUTH,
  },
});

/** El perfil de l'usuari del JWT, que ha llegit `requireUser`. Mai no surt del cos. */
function currentPerfilId(req: Request): string {
  const perfilId = (req as AuthenticatedRequest).account?.perfilId;
  if (!perfilId) throw profileNotFound();
  return perfilId;
}

/**
 * `POST /api/v1/punts` (HU28, TG-214). Es munta a `/punts` amb el `GET` públic del mapa: per això
 * `requireUser` va a la ruta i no a tot el router.
 */
export function createPropostesRouter({ requireUser, service }: PropostesRouterOptions): Router {
  const router = Router();

  router.post('/', requireUser, async (req, res) => {
    const nou = PuntProposatNouSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) {
      throw new ApiError(
        503,
        'database_unavailable',
        "L'API no té DATABASE_URL: no es poden proposar punts",
      );
    }
    const punt = await service.create(perfilId, nou);
    res.status(201).set('Cache-Control', 'no-store').json(punt);
  });

  return router;
}
