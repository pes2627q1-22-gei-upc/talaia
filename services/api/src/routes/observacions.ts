import {
  MAX_FOTOS_REGISTRE,
  NIGHT_YEAR_MAX,
  NIGHT_YEAR_MIN,
  TIPUS_FOTO,
  type FotoNova,
  type FotoRegistre,
  type PujadaFoto,
  type RegistreObservacio,
  type RegistreObservacioCanvis,
  type RegistreObservacioCreat,
  type RegistreObservacioNou,
  type ResumRegistreObservacio,
} from '@talaia/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';

import type { AuthenticatedRequest } from '../middleware/auth';
import { ApiError } from '../middleware/errors';
import type { ObservacionsService } from '../observacions/observacionsService';
import type { ObservationEventsService } from '../esdeveniments/esdevenimentsService';
import { EsdevenimentsResponseSchema } from './esdeveniments.contract';
import { registry } from '../openapi';
import { ERRORS_AUTH, errorResponse, profileNotFound } from './auth';
import { InsigniaNovaSchema, TrofeuNouSchema } from './trofeus.contract';

export type ObservacionsRouterOptions = {
  /** `requireAuth` amb `accountStatus`: JWT vàlid i compte no bloquejat (`routes/index.ts`). */
  requireUser: RequestHandler;
  /** Sense `DATABASE_URL` no n'hi ha, i les rutes responen 503 `database_unavailable`. */
  service?: ObservacionsService;
  observationEvents?: ObservationEventsService;
};

const isYearInRange = (year: number) => year >= NIGHT_YEAR_MIN && year <= NIGHT_YEAR_MAX;

const FotoNovaSchema: z.ZodType<FotoNova> = z
  .strictObject({
    tipus: z
      .enum(TIPUS_FOTO, { error: `tipus ha de ser un de: ${TIPUS_FOTO.join(', ')}` })
      .meta({ description: 'Tipus del fitxer; en fixa l’extensió. Els mateixos que el bucket.' }),
  })
  .meta({ id: 'FotoNova' });

const DataHoraSchema = z.iso
  .datetime({ offset: true, error: 'dataHora ha de ser una data ISO 8601 amb zona' })
  // Fora d'aquests anys, `defaultNight` no pot calcular la nit (`NightSchema`).
  .refine((dataHora) => isYearInRange(new Date(dataHora).getUTCFullYear()), {
    error: `dataHora ha de ser entre el ${NIGHT_YEAR_MIN} i el ${NIGHT_YEAR_MAX}`,
  })
  .meta({
    description: `Entre el ${NIGHT_YEAR_MIN} i el ${NIGHT_YEAR_MAX}, i com a molt 1 h en el futur`,
    example: '2026-11-28T21:00:00Z',
  });

const ValoracioSchema = z
  .number({ error: 'valoracio ha de ser un enter de 1 a 5' })
  .int({ error: 'valoracio ha de ser un enter de 1 a 5' })
  .min(1, { error: 'valoracio ha de ser un enter de 1 a 5' })
  .max(5, { error: 'valoracio ha de ser un enter de 1 a 5' });

const NotesSchema = z
  .string({ error: 'notes ha de ser un text' })
  .min(1, { error: 'notes no pot ser buit' })
  .max(2000, { error: 'notes pot tenir com a molt 2000 caràcters' })
  // Postgres no desa el caràcter nul en un `text`: sense això, 503 en lloc de 400.
  .refine((text) => !text.includes('\u0000'), { error: 'notes no pot tenir el caràcter nul' })
  .nullable();

const EsdevenimentIdSchema = z
  .string({ error: 'esdevenimentId ha de ser un text' })
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    error: "esdevenimentId ha de ser l'id d'un esdeveniment",
  })
  .max(200, { error: "esdevenimentId ha de ser l'id d'un esdeveniment" })
  .nullable()
  .meta({ description: 'L’`id` de `GET /esdeveniments/{id}`', example: 'geminides-2026' });

/**
 * HU21: el lloc (un punt o un mirador personal, TG-321), data i hora, valoració, notes, fenomen
 * opcional i les fotos que es pujaran. Estricte: un camp desconegut (per exemple un `perfilId`) és
 * un 400. L'usuari surt del JWT.
 */
const RegistreObservacioNouSchema: z.ZodType<RegistreObservacioNou> = z
  .strictObject({
    puntId: z.uuid({ error: 'puntId ha de ser un UUID' }).optional().meta({
      description:
        'Un punt publicat (`id` de la fitxa i del GeoJSON del mapa). Exactament un de `puntId` i `miradorId`.',
    }),
    miradorId: z.uuid({ error: 'miradorId ha de ser un UUID' }).optional().meta({
      description:
        'Un mirador personal de l’usuari que no s’ha esborrat (`id` de `GET /perfil/miradors`). Exactament un de `puntId` i `miradorId`.',
    }),
    dataHora: DataHoraSchema,
    valoracio: ValoracioSchema.meta({ description: 'La valoració de la nit, privada' }),
    valoracioLloc: z
      .number({ error: 'valoracioLloc ha de ser un enter de 1 a 5' })
      .int({ error: 'valoracioLloc ha de ser un enter de 1 a 5' })
      .min(1, { error: 'valoracioLloc ha de ser un enter de 1 a 5' })
      .max(5, { error: 'valoracioLloc ha de ser un enter de 1 a 5' })
      .optional()
      .meta({
        description:
          'La valoració del lloc (HU53), només amb `puntId`. Compta per a la mitjana de `GET /punts/{id}`, que és pública i no diu de qui són.',
      }),
    notes: NotesSchema.optional(),
    esdevenimentId: EsdevenimentIdSchema.optional(),
    fotos: z
      .array(FotoNovaSchema)
      .max(MAX_FOTOS_REGISTRE, {
        error: `Com a molt ${MAX_FOTOS_REGISTRE} fotos per observació`,
      })
      .optional()
      .meta({
        description: 'Les fotos que l’app pujarà (0–5): se’n retorna una pujada per cada una',
      }),
  })
  .refine((registre) => (registre.puntId === undefined) !== (registre.miradorId === undefined), {
    error: 'Cal exactament un de puntId i miradorId',
  })
  .refine((registre) => registre.valoracioLloc === undefined || registre.miradorId === undefined, {
    error: 'valoracioLloc només es pot enviar amb puntId',
  })
  .meta({ id: 'RegistreObservacioNou' });

/**
 * HU23: només els camps que canvien, almenys un. Estricte: el lloc (`puntId`, `miradorId`) no es
 * pot canviar, i qualsevol altre camp és un 400.
 */
const RegistreObservacioCanvisSchema: z.ZodType<RegistreObservacioCanvis> = z
  .strictObject({
    dataHora: DataHoraSchema.optional(),
    valoracio: ValoracioSchema.optional(),
    notes: NotesSchema.optional().meta({ description: '`null` treu les notes' }),
    esdevenimentId: EsdevenimentIdSchema.optional().meta({
      description: '`null` treu el fenomen',
      example: 'geminides-2026',
    }),
  })
  .refine((canvis) => Object.keys(canvis).length > 0, {
    error: 'Cal almenys un camp: dataHora, valoracio, notes o esdevenimentId',
  })
  .meta({ id: 'RegistreObservacioCanvis' });

const FotoRegistreSchema: z.ZodType<FotoRegistre> = z
  .object({
    id: z.string(),
    ordre: z.number().int().min(0).max(4),
    url: z.string().nullable().meta({
      description: 'URL signada d’1 h; `null` mentre el fitxer no s’ha pujat',
    }),
    dataCreacio: z.iso.datetime(),
  })
  .meta({ id: 'FotoRegistre' });

const PuntRegistreSchema = z.object({
  id: z.string().meta({ description: 'Id del punt: el de `GET /punts/{id}`' }),
  nom: z.string(),
  municipi: z.string(),
  publicat: z.boolean().meta({ description: '`false` si el punt s’ha retirat després' }),
});

const MiradorRegistreSchema = z.object({
  id: z.string().meta({ description: 'Id del mirador: el de `GET /perfil/miradors`' }),
  nom: z.string(),
  esborrat: z.boolean().meta({
    description: '`true` si l’usuari l’ha esborrat després: ja no és a «Els meus miradors»',
  }),
});

const campsRegistre = {
  id: z.string(),
  punt: PuntRegistreSchema.nullable().meta({
    description: 'El punt del catàleg; `null` si l’observació és d’un mirador personal',
  }),
  mirador: MiradorRegistreSchema.nullable().meta({
    description: 'El mirador personal (TG-321); `null` si l’observació és d’un punt',
  }),
  esdevenimentId: z.string().nullable(),
  dataHora: z.iso.datetime(),
  nit: z.iso.date().meta({
    description: 'La nit de `dataHora`: de les 12:00 locals d’aquest dia a les 12:00 de l’endemà',
  }),
  valoracio: z.number().int().min(1).max(5),
  notes: z.string().nullable(),
  dataCreacio: z.iso.datetime(),
  dataActualitzacio: z.iso.datetime(),
};

const RegistreObservacioSchema: z.ZodType<RegistreObservacio> = z
  .object({ ...campsRegistre, fotos: z.array(FotoRegistreSchema) })
  .meta({ id: 'RegistreObservacio' });

const PujadaFotoSchema: z.ZodType<PujadaFoto> = z
  .object({
    fotoId: z.string(),
    ordre: z.number().int().min(0).max(4),
    path: z.string().meta({ example: '<perfil>/<registre>/<foto>.jpg' }),
    token: z.string().meta({
      description:
        "Per a `supabase.storage.from('observacions').uploadToSignedUrl(path, token, fitxer)`. Val 2 h.",
    }),
  })
  .meta({ id: 'PujadaFoto' });

const RegistreObservacioCreatSchema: z.ZodType<RegistreObservacioCreat> = z
  .object({
    ...campsRegistre,
    fotos: z.array(FotoRegistreSchema),
    pujades: z.array(PujadaFotoSchema),
    trofeusNous: z.array(TrofeuNouSchema).meta({
      description: 'Nivells atorgats en crear aquest registre; pot ser una llista buida.',
    }),
    insigniesNoves: z
      .array(InsigniaNovaSchema)
      .meta({ description: 'Insígnies i edicions acabades de descobrir.' }),
  })
  .meta({ id: 'RegistreObservacioCreat' });

const ResumRegistreObservacioSchema: z.ZodType<ResumRegistreObservacio> = z
  .object({
    ...campsRegistre,
    miniatura: z.string().nullable().meta({
      description: 'URL signada d’1 h de la primera foto pujada; `null` si no n’hi ha cap',
    }),
    nombreFotos: z.number().int().min(0).max(5),
  })
  .meta({ id: 'ResumRegistreObservacio' });

const RegistreParamsSchema = z.object({
  id: z.uuid({ error: 'id ha de ser un UUID' }).meta({ description: 'L’`id` de l’observació' }),
});

const FotoParamsSchema = RegistreParamsSchema.extend({
  fotoId: z.uuid({ error: 'fotoId ha de ser un UUID' }).meta({ description: 'L’`id` de la foto' }),
});

const AcceptLanguageHeaders = z.object({
  'Accept-Language': z.string().optional().meta({ example: 'es-ES,es;q=0.9' }),
});

const ObservationEventQuery = z.object({
  dataHora: z.iso
    .datetime({ offset: true })
    .refine((value) => isYearInRange(new Date(value).getUTCFullYear()), {
      error: `dataHora ha de ser entre el ${NIGHT_YEAR_MIN} i el ${NIGHT_YEAR_MAX}`,
    })
    .meta({ description: 'Data i hora de l’observació amb zona horària' }),
});

registry.registerPath({
  method: 'get',
  path: '/observacions/esdeveniments-disponibles',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Esdeveniments disponibles per a la data d’una observació',
  description: 'Esdeveniments públics elegibles per la mateixa finestra que POST /observacions.',
  request: { query: ObservationEventQuery, headers: AcceptLanguageHeaders },
  responses: {
    200: {
      description: 'Esdeveniments elegibles',
      content: { 'application/json': { schema: EsdevenimentsResponseSchema } },
    },
    400: errorResponse('`validation_error`: dataHora absent o invàlida'),
    404: errorResponse('`profile_not_found`: l’usuari no té perfil'),
    ...ERRORS_AUTH,
    503: errorResponse('`database_unavailable` o `reference_point_unavailable`'),
  },
});

const NO_PROFILE = '`profile_not_found`: l’usuari encara no té perfil (cal `POST /perfil`)';
const STORAGE = '`storage_unavailable`: Supabase Storage no respon o l’API no en té la clau';
const NO_DB = '`database_unavailable`: l’API no té `DATABASE_URL`';
const UNAVAILABLE = `No es pot validar el JWT de Supabase; ${NO_DB}; ${STORAGE}`;
// Les lectures no depenen de Storage: si falla, les URL de les fotos surten a `null`.
const UNAVAILABLE_LECTURA = `No es pot validar el JWT de Supabase; ${NO_DB}`;

registry.registerPath({
  method: 'post',
  path: '/observacions',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Registra una observació de l’usuari autenticat (HU21)',
  description:
    'En un punt publicat o en un mirador personal de l’usuari que no s’ha esborrat (`puntId` o `miradorId`, exactament un dels dos) i, si n’hi ha, amb un esdeveniment que `GET /esdeveniments/{id}` retorni. La data de l’observació ha d’estar entre el migdia local anterior al primer dia i el migdia posterior a l’últim (inici inclòs, fi exclosa; Europe/Madrid). N’hi pot haver diverses al mateix lloc i la mateixa nit (una posta i una sortida de sol), però no dues a la mateixa `dataHora`: és un doble toc. Com a molt 500 per usuari. Les fotos no viatgen aquí: la resposta porta una pujada per foto demanada, i l’app hi puja el fitxer directament al bucket privat (ADR-0039). Una foto que no s’ha pujat al cap de 2 h s’esborra.',
  request: {
    headers: AcceptLanguageHeaders,
    body: {
      required: true,
      content: { 'application/json': { schema: RegistreObservacioNouSchema } },
    },
  },
  responses: {
    201: {
      description: 'L’observació creada, amb les fotos pendents de pujar i les seves pujades',
      content: { 'application/json': { schema: RegistreObservacioCreatSchema } },
    },
    400: errorResponse(
      '`validation_error`: el cos no és vàlid (cap o tots dos de `puntId` i `miradorId`, valoració fora de 1–5, `valoracioLloc` amb `miradorId`, més de 5 fotos, un tipus de fitxer no admès, `dataHora` a més d’1 h en el futur o fora dels anys en què es pot calcular la nit…)',
    ),
    404: errorResponse(NO_PROFILE),
    409: errorResponse(
      '`observation_already_exists`: ja té una observació en aquest lloc amb la mateixa `dataHora` (un doble toc); `observation_limit_reached`: ja en té 500',
    ),
    422: errorResponse(
      '`punt_not_found`: cap punt publicat amb aquest id; `viewpoint_not_found`: l’usuari no té cap mirador amb aquest id (o l’ha esborrat); `event_not_found`: cap esdeveniment públic amb aquest id; `event_outside_observation_window`: observació fora de la finestra del seu esdeveniment',
    ),
    ...ERRORS_AUTH,
    503: errorResponse(UNAVAILABLE),
  },
});

registry.registerPath({
  method: 'post',
  path: '/observacions/{id}/fotos',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Afegeix una foto a una observació pròpia',
  description:
    'Fa servir la primera posició lliure (0–4). Les fotos que no s’han pujat i tenen més de 2 h no hi compten.',
  request: {
    params: RegistreParamsSchema,
    body: { required: true, content: { 'application/json': { schema: FotoNovaSchema } } },
  },
  responses: {
    201: {
      description: 'La pujada de la foto',
      content: { 'application/json': { schema: PujadaFotoSchema } },
    },
    400: errorResponse('`validation_error`: l’`id` o el tipus de fitxer no són vàlids'),
    404: errorResponse(
      `\`observation_not_found\`: l’usuari no té cap observació amb aquest \`id\`; ${NO_PROFILE}`,
    ),
    409: errorResponse('`photo_limit_reached`: l’observació ja té 5 fotos'),
    ...ERRORS_AUTH,
    503: errorResponse(UNAVAILABLE),
  },
});

registry.registerPath({
  method: 'get',
  path: '/observacions',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Les observacions de l’usuari autenticat, de la més recent a la més antiga (HU22)',
  description:
    'Amb la miniatura (URL signada d’1 h de la primera foto pujada) i el nombre de fotos pujades. També les d’un punt retirat (`punt.publicat: false`). Si Storage no respon, la llista surt igualment, amb `miniatura: null`.',
  request: { headers: AcceptLanguageHeaders },
  responses: {
    200: {
      description: 'Les observacions (una llista buida si no en té cap)',
      content: { 'application/json': { schema: z.array(ResumRegistreObservacioSchema) } },
    },
    404: errorResponse(NO_PROFILE),
    ...ERRORS_AUTH,
    503: errorResponse(UNAVAILABLE_LECTURA),
  },
});

registry.registerPath({
  method: 'get',
  path: '/observacions/{id}',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Una observació de l’usuari autenticat amb totes les fotos (HU21)',
  description:
    'Les fotos porten una URL signada d’1 h, o `null` si encara no s’han pujat o si Storage no respon. Les que fa més de 2 h que s’esperen s’esborren. Una observació d’un altre usuari respon igual que una que no existeix.',
  request: { headers: AcceptLanguageHeaders, params: RegistreParamsSchema },
  responses: {
    200: {
      description: 'L’observació',
      content: { 'application/json': { schema: RegistreObservacioSchema } },
    },
    400: errorResponse('`validation_error`: l’`id` no és un UUID'),
    404: errorResponse(
      `\`observation_not_found\`: l’usuari no té cap observació amb aquest \`id\`; ${NO_PROFILE}`,
    ),
    ...ERRORS_AUTH,
    503: errorResponse(UNAVAILABLE_LECTURA),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/observacions/{id}',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Modifica una observació de l’usuari autenticat (HU23)',
  description:
    'Només els camps que canvien. El lloc no es pot canviar. `notes: null` i `esdevenimentId: null` els treuen. Si canvia el fenomen o la `dataHora`, el fenomen es torna a validar amb la finestra d’observació, com al `POST`. Si canvia la `dataHora`, no pot coincidir amb una altra observació seva al mateix lloc (punt o mirador). Una observació d’un punt retirat o d’un mirador esborrat es pot continuar modificant. **Si s’hi posa un fenomen o es canvia la `dataHora`, s’atorguen els trofeus i les insígnies que la correcció completa (no es tornen a la resposta); no se’n treu cap.** Respon com `GET /observacions/{id}`, amb les URL signades de les fotos.',
  request: {
    headers: AcceptLanguageHeaders,
    params: RegistreParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: RegistreObservacioCanvisSchema } },
    },
  },
  responses: {
    200: {
      description: 'L’observació modificada',
      content: { 'application/json': { schema: RegistreObservacioSchema } },
    },
    400: errorResponse(
      '`validation_error`: cos buit, un camp desconegut (també `puntId` o `miradorId`), un valor fora de rang o una `dataHora` a més d’1 h en el futur',
    ),
    404: errorResponse(
      `\`observation_not_found\`: l’usuari no té cap observació amb aquest \`id\`; ${NO_PROFILE}`,
    ),
    409: errorResponse(
      '`observation_already_exists`: ja té una altra observació en aquest lloc amb la nova `dataHora`',
    ),
    422: errorResponse(
      '`event_not_found`: cap esdeveniment públic amb aquest id; `event_outside_observation_window`: la `dataHora` no encaixa amb la finestra del fenomen',
    ),
    ...ERRORS_AUTH,
    503: errorResponse(UNAVAILABLE_LECTURA),
  },
});

registry.registerPath({
  method: 'delete',
  path: '/observacions/{id}',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Esborra una observació de l’usuari autenticat i les seves fotos (HU24)',
  description:
    'Primer s’esborra l’observació, amb les fotos, a la base de dades: si falla, respon 503 `service_unavailable` i no s’esborra res. Després, ja confirmat l’esborrat, s’esborren els fitxers del bucket amb un temps límit de 5 s. Si Storage falla o no respon a temps, respon 204 igualment (l’observació ja no hi és) i els camins dels fitxers que poden haver quedat orfes s’escriuen al log de l’API. No es pot desfer. **Esborrar una observació no treu cap trofeu ni insígnia ja guanyats**, encara que l’observació hagi estat la que els va atorgar. Una observació d’un altre usuari respon igual que una que no existeix.',
  request: { params: RegistreParamsSchema },
  responses: {
    204: { description: 'L’observació i les seves fotos s’han esborrat' },
    400: errorResponse('`validation_error`: l’`id` no és un UUID'),
    404: errorResponse(
      `\`observation_not_found\`: l’usuari no té cap observació amb aquest \`id\`; ${NO_PROFILE}`,
    ),
    ...ERRORS_AUTH,
    503: errorResponse(
      `${UNAVAILABLE_LECTURA}; \`service_unavailable\`: la base de dades ha fallat en esborrar-la (no s’ha esborrat res; es pot tornar a provar)`,
    ),
  },
});

registry.registerPath({
  method: 'delete',
  path: '/observacions/{id}/fotos/{fotoId}',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Treu una foto d’una observació pròpia (HU23)',
  description:
    'Esborra el fitxer i la foto, i en deixa lliure la posició (`ordre`) per a una foto nova. El fitxer s’esborra abans del commit: si Storage falla, respon 503 i la foto es manté sencera. Si el fitxer ja s’ha esborrat però després falla la base de dades, respon 503 i la foto continua a l’observació sense fitxer (`url: null`); tornar-la a treure l’acaba d’esborrar, perquè un camí que ja no hi és no és cap error a Storage.',
  request: { params: FotoParamsSchema },
  responses: {
    204: { description: 'La foto s’ha esborrat' },
    400: errorResponse('`validation_error`: l’`id` o el `fotoId` no són UUID'),
    404: errorResponse(
      `\`observation_not_found\`: l’usuari no té cap observació amb aquest \`id\`; \`photo_not_found\`: l’observació no té cap foto amb aquest \`fotoId\`; ${NO_PROFILE}`,
    ),
    ...ERRORS_AUTH,
    503: errorResponse(UNAVAILABLE),
  },
});

registry.registerPath({
  method: 'post',
  path: '/observacions/{id}/fotos/{fotoId}/pujada',
  tags: ['Observacions'],
  security: [{ BearerSupabase: [] }],
  summary: 'Confirma la pujada d’una foto a Storage (TG-205)',
  description:
    'L’app la crida després de pujar el fitxer amb el `token` de `POST /observacions` o `POST /observacions/{id}/fotos`. Si l’observació o la foto ja no existeixen (per exemple, s’han esborrat mentre es pujava), esborra el fitxer de Storage perquè no quedi orfe i respon 404; si Storage falla, el 404 es manté i l’error només s’escriu al log. L’app no dona la pujada per fallida si aquesta crida falla, perquè el fitxer ja hi és: ho escriu al log i continua. Una pujada que acaba sense aquesta crida (l’app es tanca o la crida falla) pot deixar el fitxer al bucket.',
  request: { params: FotoParamsSchema },
  responses: {
    204: { description: 'La foto existeix: la pujada queda confirmada' },
    400: errorResponse('`validation_error`: l’`id` o el `fotoId` no són UUID'),
    404: errorResponse(
      `\`observation_not_found\`: l’usuari no té cap observació amb aquest \`id\`; \`photo_not_found\`: l’observació no té cap foto amb aquest \`fotoId\`.; ${NO_PROFILE}`,
    ),
    ...ERRORS_AUTH,
    503: errorResponse(`No es pot validar el JWT de Supabase; ${NO_DB}`),
  },
});

/** El perfil de l'usuari del JWT, que `requireUser` ha llegit. Mai no surt de la petició. */
export function currentPerfilId(req: Request): string {
  const perfilId = (req as AuthenticatedRequest).account?.perfilId;
  if (!perfilId) throw profileNotFound();
  return perfilId;
}

const databaseUnavailable = () =>
  new ApiError(
    503,
    'database_unavailable',
    "L'API no té DATABASE_URL: les observacions no estan disponibles",
  );

// Dades personals i URL signades: cap memòria cau no les ha de desar.
const NO_CACHE = { 'Cache-Control': 'no-store', Vary: 'Accept-Language' };

/** `/api/v1/observacions` (HU21, TG-200): els registres d'observació de l'usuari autenticat. */
export function createObservacionsRouter({
  requireUser,
  service,
  observationEvents,
}: ObservacionsRouterOptions): Router {
  const router = Router();
  router.use(requireUser);

  router.post('/', async (req, res) => {
    const registre = RegistreObservacioNouSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res
      .set(NO_CACHE)
      .status(201)
      .json(await service.create(perfilId, registre, req.get('Accept-Language')));
  });

  router.post('/:id/fotos', async (req, res) => {
    const { id } = RegistreParamsSchema.parse(req.params);
    const foto = FotoNovaSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res
      .set(NO_CACHE)
      .status(201)
      .json(await service.addFoto(perfilId, id, foto));
  });

  router.patch('/:id', async (req, res) => {
    const { id } = RegistreParamsSchema.parse(req.params);
    const canvis = RegistreObservacioCanvisSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set(NO_CACHE).json(await service.update(perfilId, id, canvis, req.get('Accept-Language')));
  });

  router.delete('/:id', async (req, res) => {
    const { id } = RegistreParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    await service.remove(perfilId, id);
    res.set(NO_CACHE).status(204).end();
  });

  router.post('/:id/fotos/:fotoId/pujada', async (req, res) => {
    const { id, fotoId } = FotoParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    await service.confirmFoto(perfilId, id, fotoId);
    res.set(NO_CACHE).status(204).end();
  });

  router.delete('/:id/fotos/:fotoId', async (req, res) => {
    const { id, fotoId } = FotoParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    await service.removeFoto(perfilId, id, fotoId);
    res.set(NO_CACHE).status(204).end();
  });

  router.get('/', async (req, res) => {
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set(NO_CACHE).json(await service.list(perfilId, req.get('Accept-Language')));
  });

  router.get('/esdeveniments-disponibles', async (req, res) => {
    const { dataHora } = ObservationEventQuery.parse(req.query);
    currentPerfilId(req);
    if (!observationEvents) throw databaseUnavailable();
    res
      .set(NO_CACHE)
      .json(await observationEvents.list(new Date(dataHora), req.get('Accept-Language')));
  });

  router.get('/:id', async (req, res) => {
    const { id } = RegistreParamsSchema.parse(req.params);
    const perfilId = currentPerfilId(req);
    if (!service) throw databaseUnavailable();
    res.set(NO_CACHE).json(await service.get(perfilId, id, req.get('Accept-Language')));
  });

  return router;
}
