import type { CodiPla, MissatgePla, MissatgePlaNou, ParticipantPla, UnioPla } from '@talaia/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import { ApiError } from '../middleware/errors';
import { registry } from '../openapi';
import { MAX_MISSATGES, MAX_PARTICIPANTS } from '../plans/xatPlaRepository';
import {
  CODI_PLA,
  MAX_MISSATGES_PER_MINUT,
  MAX_UNIONS_PER_HORA,
  type XatPlaService,
} from '../plans/xatPlaService';
import { ERRORS_AUTH, errorResponse } from './auth';
import { currentPerfilId, NO_PROFILE, PlaParamsSchema, RolAlPlaSchema } from './plans';
import { senseBuits } from './query';

export type XatPlaRouterOptions = {
  /** `requireAuth` amb `accountStatus`: JWT vàlid i compte no bloquejat (`routes/index.ts`). */
  requireUser: RequestHandler;
  /** Sense `DATABASE_URL` no n'hi ha, i les rutes responen 503 `database_unavailable`. */
  service?: XatPlaService;
};

/** Com el `check` de `plans_missatges.text`: `char_length` compta caràcters, no unitats UTF-16. */
const MAX_TEXT = 1000;
const caracters = (text: string) => [...text].length;

const CodiSchema = z
  .string({ error: 'codi ha de ser un text' })
  .trim()
  .toUpperCase()
  .regex(CODI_PLA, { error: 'codi ha de tenir 8 lletres o xifres, sense 0, O, 1, I ni L' })
  .meta({
    description:
      'El codi d’invitació que ha compartit el creador. S’hi accepten espais als extrems i minúscules.',
    example: 'K7QM4XPA',
  });

/** Estricte: un camp de més (per exemple un `perfilId`) és un 400. El perfil surt del JWT. */
const UnirSePlaSchema: z.ZodType<CodiPla> = z
  .strictObject({ codi: CodiSchema })
  .meta({ id: 'UnirSePla' });

const CodiPlaSchema: z.ZodType<CodiPla> = z
  .object({ codi: z.string().meta({ example: 'K7QM4XPA' }) })
  .meta({ id: 'CodiPla' });

const UnioPlaSchema: z.ZodType<UnioPla> = z
  .object({
    plaId: z.string().meta({ description: 'L’`id` per obrir el pla amb `GET /plans/{id}`' }),
    rol: RolAlPlaSchema,
  })
  .meta({ id: 'UnioPla' });

const ParticipantPlaSchema: z.ZodType<ParticipantPla> = z
  .object({
    perfilId: z
      .string()
      .meta({ description: 'El `Perfil.id`, el de `autor.perfilId` dels missatges' }),
    nom: z.string().nullable(),
    avatarUrl: z.string().nullable(),
    rol: RolAlPlaSchema,
    dataUnio: z.iso
      .datetime()
      .meta({ description: 'Quan s’hi va unir; per al creador, quan va crear el pla' }),
  })
  .meta({ id: 'ParticipantPla' });

/** El mateix que el `check` de la migració: d'1 a 1.000 caràcters i no només espais. */
const MissatgePlaNouSchema: z.ZodType<MissatgePlaNou> = z
  .strictObject({
    text: z
      .string({ error: 'text ha de ser un text' })
      .refine((text) => caracters(text) <= MAX_TEXT, {
        error: `text pot tenir com a molt ${MAX_TEXT} caràcters`,
      })
      .refine((text) => /[^ \t\n\r]/.test(text), { error: 'text no pot ser buit ni només espais' })
      // Postgres no desa el caràcter nul en un `text` (22021): sense això, seria un 503.
      .refine((text) => !text.includes('\u0000'), { error: 'text no pot tenir el caràcter nul' })
      .meta({
        description: `D’1 a ${MAX_TEXT} caràcters, sense que pugui ser només espais. Es desa tal com arriba.`,
        example: 'Hi anem amb el meu cotxe?',
      }),
  })
  .meta({ id: 'MissatgePlaNou' });

const MissatgePlaSchema: z.ZodType<MissatgePla> = z
  .object({
    id: z.string(),
    autor: z.object({
      perfilId: z.string().meta({ description: 'El `Perfil.id` de qui l’ha escrit' }),
      nom: z.string().nullable(),
    }),
    text: z.string(),
    dataCreacio: z.iso
      .datetime()
      .meta({ description: 'El cursor per a la consulta següent (`?des=`)' }),
  })
  .meta({ id: 'MissatgePla' });

const MissatgesQuerySchema = z
  .object({
    des: z.iso
      .datetime({ offset: true, error: 'des ha de ser una data ISO 8601 amb zona' })
      .optional()
      .meta({
        description:
          'La consulta periòdica: la `dataCreacio` de l’últim missatge que ja té l’app. Es tornen tots els del marge (de `des` menys 10 s fins a `des`, ADR-0044), que l’app descarta per `id` si ja els té, i els posteriors, com a molt 200. La consulta següent porta la `dataCreacio` de l’últim que ha rebut.',
        example: '2026-12-13T20:15:02.123Z',
      }),
    abans: z.uuid({ error: 'abans ha de ser l’id d’un missatge' }).optional().meta({
      description:
        'L’historial: l’`id` del missatge més antic que ja té l’app. Es tornen els 200 anteriors; `[]` si no n’hi ha més o si el missatge no és d’aquest pla.',
    }),
  })
  .refine(({ des, abans }) => des === undefined || abans === undefined, {
    error: 'des i abans no van junts',
  });

const PLAN_NOT_FOUND = `\`plan_not_found\`: el pla no existeix, o l’usuari no l’ha creat ni hi participa; ${NO_PROFILE}`;

/** 429 amb `Retry-After`, com `/visibilitat` i `/punts/{id}/rutes`. */
const tooManyRequests = (description: string) => ({
  ...errorResponse(description),
  headers: z.object({
    'Retry-After': z
      .string()
      .meta({ description: 'Segons que falten per poder tornar-ho a provar' }),
  }),
});

registry.registerPath({
  method: 'post',
  path: '/plans/{id}/codi',
  tags: ['Plans'],
  security: [{ BearerSupabase: [] }],
  summary: 'El codi d’invitació d’un pla, per compartir-lo (HU50, TG-302)',
  description:
    'Només el creador. La primera vegada el genera (8 caràcters, sense 0/O ni 1/I/L); després torna sempre el mateix. Qui el té s’hi pot unir amb `POST /plans/unir-se`.',
  request: { params: PlaParamsSchema },
  responses: {
    200: {
      description: 'El codi del pla',
      content: { 'application/json': { schema: CodiPlaSchema } },
    },
    400: errorResponse('`validation_error`: l’`id` no és un UUID'),
    ...ERRORS_AUTH,
    403: errorResponse(
      '`plan_creator_only`: l’usuari hi participa però no l’ha creat; `account_blocked`: el compte està bloquejat (HU41)',
    ),
    404: errorResponse(PLAN_NOT_FOUND),
  },
});

registry.registerPath({
  method: 'post',
  path: '/plans/unir-se',
  tags: ['Plans'],
  security: [{ BearerSupabase: [] }],
  summary: 'Uneix l’usuari autenticat al pla d’un codi (HU50, TG-302)',
  description: `Unir-se dues vegades no fa res (200), i el creador que hi entra amb el seu codi continua sent-ne el creador. Com a molt ${MAX_PARTICIPANTS} participants a part del creador, i ${MAX_UNIONS_PER_HORA} intents per usuari i hora, també els que fallen.`,
  request: {
    body: { required: true, content: { 'application/json': { schema: UnirSePlaSchema } } },
  },
  responses: {
    200: {
      description: 'Ja hi era (o n’és el creador): no ha canviat res',
      content: { 'application/json': { schema: UnioPlaSchema } },
    },
    201: {
      description: 'S’hi acaba d’unir com a participant',
      content: { 'application/json': { schema: UnioPlaSchema } },
    },
    400: errorResponse('`validation_error`: el cos no és vàlid o el codi no té el format'),
    404: errorResponse(`\`invite_code_not_found\`: cap pla no té aquest codi; ${NO_PROFILE}`),
    409: errorResponse(
      `\`participant_limit_reached\`: el pla ja té ${MAX_PARTICIPANTS} participants`,
    ),
    429: tooManyRequests(
      `\`too_many_requests\`: l’usuari ja ha provat ${MAX_UNIONS_PER_HORA} codis aquesta hora`,
    ),
    ...ERRORS_AUTH,
  },
});

registry.registerPath({
  method: 'get',
  path: '/plans/{id}/participants',
  tags: ['Plans'],
  security: [{ BearerSupabase: [] }],
  summary: 'Les persones d’un pla (HU50, TG-302)',
  description:
    'Només per al creador i els participants. El creador primer, i després els participants per ordre d’arribada.',
  request: { params: PlaParamsSchema },
  responses: {
    200: {
      description: 'El creador i els participants',
      content: { 'application/json': { schema: z.array(ParticipantPlaSchema) } },
    },
    400: errorResponse('`validation_error`: l’`id` no és un UUID'),
    404: errorResponse(PLAN_NOT_FOUND),
    ...ERRORS_AUTH,
  },
});

registry.registerPath({
  method: 'get',
  path: '/plans/{id}/missatges',
  tags: ['Plans'],
  security: [{ BearerSupabase: [] }],
  summary: 'Els missatges del xat d’un pla (HU50, TG-302)',
  description: `Només per al creador i els participants. En ordre \`(dataCreacio, id)\`, com a molt ${MAX_MISSATGES}. L’app la torna a demanar cada 5 s amb \`?des=\` mentre el xat es veu (ADR-0044).`,
  request: { params: PlaParamsSchema, query: MissatgesQuerySchema },
  responses: {
    200: {
      description: `Els missatges, del més antic al més nou: sense cursor, els ${MAX_MISSATGES} darrers; amb \`des\`, els del marge i ${MAX_MISSATGES} dels posteriors; amb \`abans\`, els ${MAX_MISSATGES} anteriors`,
      content: { 'application/json': { schema: z.array(MissatgePlaSchema) } },
    },
    400: errorResponse(
      '`validation_error`: l’`id` no és un UUID, `des` no és una data amb zona, `abans` no és un UUID, o hi ha `des` i `abans` alhora',
    ),
    404: errorResponse(PLAN_NOT_FOUND),
    ...ERRORS_AUTH,
  },
});

registry.registerPath({
  method: 'post',
  path: '/plans/{id}/missatges',
  tags: ['Plans'],
  security: [{ BearerSupabase: [] }],
  summary: 'Envia un missatge al xat d’un pla (HU50, TG-302)',
  description: `Només el creador i els participants. Com a molt ${MAX_MISSATGES_PER_MINUT} missatges per usuari i minut, entre tots els plans.`,
  request: {
    params: PlaParamsSchema,
    body: { required: true, content: { 'application/json': { schema: MissatgePlaNouSchema } } },
  },
  responses: {
    201: {
      description: 'El missatge desat, com el retorna el `GET`',
      content: { 'application/json': { schema: MissatgePlaSchema } },
    },
    400: errorResponse(
      '`validation_error`: l’`id` no és un UUID, o el text és buit, només espais o massa llarg',
    ),
    404: errorResponse(PLAN_NOT_FOUND),
    429: tooManyRequests(
      `\`too_many_requests\`: l’usuari ja ha enviat ${MAX_MISSATGES_PER_MINUT} missatges aquest minut`,
    ),
    ...ERRORS_AUTH,
  },
});

const databaseUnavailable = () =>
  new ApiError(
    503,
    'database_unavailable',
    "L'API no té DATABASE_URL: el xat dels plans no està disponible",
  );

/** Dades personals: cap memòria cau (ni del mòbil ni d'un proxy) no les ha de desar. */
const NO_CACHE = { 'Cache-Control': 'no-store' };

/**
 * El xat d'un pla (HU50, TG-302, ADR-0044), muntat a `/plans` abans del router dels plans:
 * `requireUser` va a cada ruta, perquè les altres peticions de `/plans` no el passin dues vegades.
 */
export function createXatPlaRouter({ requireUser, service }: XatPlaRouterOptions): Router {
  const router = Router();

  router.post('/unir-se', requireUser, async (req, res) => {
    const { codi } = UnirSePlaSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    const { nou, unio } = await service.unirSe(perfilId, codi);
    res
      .set(NO_CACHE)
      .status(nou ? 201 : 200)
      .json(unio);
  });

  router.post('/:id/codi', requireUser, async (req, res) => {
    const { id } = PlaParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set(NO_CACHE).json(await service.codi(perfilId, id));
  });

  router.get('/:id/participants', requireUser, async (req, res) => {
    const { id } = PlaParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set(NO_CACHE).json(await service.participants(perfilId, id));
  });

  router.get('/:id/missatges', requireUser, async (req, res) => {
    const { id } = PlaParamsSchema.parse(req.params);
    const { des, abans } = MissatgesQuerySchema.parse(senseBuits(req.query));
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    const cursor = des ? { des: new Date(des) } : abans ? { abans } : undefined;
    res.set(NO_CACHE).json(await service.missatges(perfilId, id, cursor));
  });

  router.post('/:id/missatges', requireUser, async (req, res) => {
    const { id } = PlaParamsSchema.parse(req.params);
    const { text } = MissatgePlaNouSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res
      .set(NO_CACHE)
      .status(201)
      .json(await service.envia(perfilId, id, text));
  });

  return router;
}
