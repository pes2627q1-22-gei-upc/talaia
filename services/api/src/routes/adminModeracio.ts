import type {
  DecisioModeracioFoto,
  DecisioModeracioPunt,
  FotoModerada,
  FotoPendent,
  PuntPendent,
} from '@talaia/shared';
import { Router } from 'express';
import { z } from 'zod';

import { ApiError } from '../middleware/errors';
import type { ModeracioService } from '../moderacio/moderacioService';
import { registry } from '../openapi';
import { ERRORS_ADMIN, PuntAdminSchema, PuntParamsSchema } from './adminPunts';
import { errorResponse } from './auth';

const PuntPendentSchema: z.ZodType<PuntPendent> = z
  .intersection(
    PuntAdminSchema,
    z.object({
      creador: z
        .object({ id: z.string(), nom: z.string().nullable() })
        .nullable()
        .meta({ description: 'Qui l’ha proposat; `null` si ha eliminat el compte' }),
    }),
  )
  .meta({ id: 'PuntPendent' });

const DecisioModeracioPuntSchema: z.ZodType<DecisioModeracioPunt> = z
  .strictObject({
    estat: z.enum(['PUBLICAT', 'REBUTJAT']).meta({
      description:
        '`PUBLICAT` aprova el punt, que surt a l’app a la petició següent; `REBUTJAT` el descarta sense esborrar-lo',
    }),
  })
  .meta({ id: 'DecisioModeracioPunt' });

const FotoPendentSchema: z.ZodType<FotoPendent> = z
  .object({
    id: z.string(),
    puntId: z.string(),
    puntNom: z.string(),
    url: z.string().nullable().meta({
      description:
        'URL signada d’1 h del bucket privat `fotos-punts` (ADR-0039); `null` si Storage no l’ha pogut signar',
    }),
    creador: z
      .object({ id: z.string(), nom: z.string().nullable() })
      .nullable()
      .meta({ description: 'Qui l’ha pujada' }),
    dataCreacio: z.string().meta({ description: 'ISO 8601: quan es va demanar la pujada' }),
  })
  .meta({ id: 'FotoPendent' });

const DecisioModeracioFotoSchema: z.ZodType<DecisioModeracioFoto> = z
  .strictObject({
    estat: z.enum(['APROVADA', 'REBUTJADA']).meta({
      description:
        '`APROVADA` la publica a la galeria del punt; `REBUTJADA` n’esborra la fila i el fitxer',
    }),
  })
  .meta({ id: 'DecisioModeracioFoto' });

const FotoModeradaSchema: z.ZodType<FotoModerada> = z
  .object({
    id: z.string(),
    puntId: z.string(),
    estat: z.literal('APROVADA'),
    dataCreacio: z.string(),
  })
  .meta({ id: 'FotoModerada' });

const FotoParamsSchema = z.object({
  id: z.uuid({ error: 'id ha de ser un UUID' }).meta({ description: 'Id de la foto' }),
});

registry.registerPath({
  method: 'get',
  path: '/admin/moderacio/punts',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Cua de punts proposats pendents de moderació (només administradors, HU40)',
  responses: {
    200: {
      description: 'Els punts `COMUNITAT` en estat `PENDENT`, del més antic al més nou',
      content: { 'application/json': { schema: z.array(PuntPendentSchema) } },
    },
    ...ERRORS_ADMIN,
  },
});

registry.registerPath({
  method: 'patch',
  path: '/admin/moderacio/punts/{id}',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Aprova o rebutja un punt proposat (només administradors, HU40)',
  description:
    'Només es pot moderar un punt `COMUNITAT` en estat `PENDENT`, i un sol cop: el canvi és atòmic, i si dos moderadors decideixen alhora, el segon rep 409. **Aprovar-lo** (`PUBLICAT`) el fa sortir a `/punts` a la petició següent, amb l’índex a `null` fins que el worker el calcula a la propera hora i amb la foscor estimada. **Rebutjar-lo** (`REBUTJAT`) no l’esborra; el nom torna a quedar lliure per a una altra proposta.',
  request: {
    params: PuntParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: DecisioModeracioPuntSchema } },
    },
  },
  responses: {
    200: {
      description: 'El punt amb l’estat nou',
      content: { 'application/json': { schema: PuntAdminSchema } },
    },
    400: errorResponse(
      '`validation_error`: l’`id` no és un UUID, o l’`estat` no és `PUBLICAT` ni `REBUTJAT`',
    ),
    404: errorResponse('`punt_not_found`: cap punt amb aquest `id`'),
    409: errorResponse(
      '`already_moderated`: el punt no és una proposta pendent (ja s’ha moderat, o és `OFICIAL`)',
    ),
    ...ERRORS_ADMIN,
  },
});

registry.registerPath({
  method: 'get',
  path: '/admin/moderacio/fotos',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Cua de fotos dels punts pendents de moderació (només administradors, HU40)',
  description:
    'Les fotos `PENDENT` que ja s’han pujat al bucket (les que encara no s’han pujat no surten), de la més antiga a la més nova. Si Storage no pot signar les URL, la llista surt igual amb `url: null`.',
  responses: {
    200: {
      description: 'Les fotos pendents',
      content: { 'application/json': { schema: z.array(FotoPendentSchema) } },
    },
    ...ERRORS_ADMIN,
  },
});

registry.registerPath({
  method: 'patch',
  path: '/admin/moderacio/fotos/{id}',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Aprova o rebutja una foto d’un punt (només administradors, HU40)',
  description:
    'Només es pot moderar una foto `PENDENT` que ja s’ha pujat (la mateixa condició que la cua), i un sol cop. **Aprovar-la** (`APROVADA`) la fa sortir a `GET /punts/{id}/fotos` a la petició següent; un segon `PATCH` respon 409. **Rebutjar-la** (`REBUTJADA`) n’esborra el fitxer del bucket i la fila, de manera que no ocupa cap de les 5 posicions de l’usuari al punt. Primer s’esborra el fitxer i després la fila. Si Storage falla abans d’esborrar-lo, no es toca res (503 `storage_unavailable`). Si el fitxer s’ha esborrat però falla la base de dades, la fila queda `PENDENT` sense fitxer: no surt a la cua ni a la galeria, no compta per al límit de pendents, i `addFoto` l’esborra la propera vegada que aquell usuari pugi una foto al punt. **Després d’un rebuig, la foto ja no existeix: un segon `PATCH` respon 404** (també si dos moderadors decideixen alhora i el primer la rebutja, o si es torna a enviar el rebuig després d’un timeout). Un client l’ha de tractar com si el rebuig s’hagués fet bé.',
  request: {
    params: FotoParamsSchema,
    body: {
      required: true,
      content: { 'application/json': { schema: DecisioModeracioFotoSchema } },
    },
  },
  responses: {
    200: {
      description: 'Aprovada: la foto amb l’estat nou',
      content: { 'application/json': { schema: FotoModeradaSchema } },
    },
    204: { description: 'Rebutjada: la foto i el fitxer s’han esborrat' },
    400: errorResponse(
      '`validation_error`: l’`id` no és un UUID, o l’`estat` no és `APROVADA` ni `REBUTJADA`',
    ),
    404: errorResponse(
      '`photo_not_found`: cap foto amb aquest `id`, també després de rebutjar-la (ja no existeix)',
    ),
    409: errorResponse(
      '`photo_not_uploaded`: la foto està reservada però encara no se n’ha pujat el fitxer; `already_moderated`: la foto ja no és `PENDENT`',
    ),
    ...ERRORS_ADMIN,
    // Després d'`ERRORS_ADMIN`, que ja en porta un de genèric.
    503: errorResponse(
      '`storage_unavailable`: Storage ha fallat abans d’esborrar el fitxer i no s’ha tocat res; `database_unavailable`: sense base de dades',
    ),
  },
});

const databaseUnavailable = () =>
  new ApiError(
    503,
    'database_unavailable',
    "L'API no té DATABASE_URL: la moderació no està disponible",
  );

/**
 * `/admin/moderacio` (HU40, TG-220): els punts proposats i les fotos dels punts. No posa
 * l'autenticació: el munta `createAdminRouter`, després de `requireUser` i `requireAdmin`. Sense
 * `service` (no hi ha `DATABASE_URL`), les rutes responen 503.
 */
export function createAdminModeracioRouter(service: ModeracioService | undefined): Router {
  const router = Router();
  const servei = () => {
    if (!service) throw databaseUnavailable();
    return service;
  };

  router.get('/punts', async (_req, res) => {
    const punts = await servei().listPuntsPendents();
    res.set('Cache-Control', 'no-store').json(punts);
  });

  router.patch('/punts/:id', async (req, res) => {
    const { id } = PuntParamsSchema.parse(req.params);
    const decisio = DecisioModeracioPuntSchema.parse(req.body ?? {});
    const punt = await servei().moderaPunt(id, decisio);
    res.set('Cache-Control', 'no-store').json(punt);
  });

  router.get('/fotos', async (_req, res) => {
    const fotos = await servei().listFotosPendents();
    res.set('Cache-Control', 'no-store').json(fotos);
  });

  router.patch('/fotos/:id', async (req, res) => {
    const { id } = FotoParamsSchema.parse(req.params);
    const decisio = DecisioModeracioFotoSchema.parse(req.body ?? {});
    const foto = await servei().moderaFoto(id, decisio);
    res.set('Cache-Control', 'no-store');
    if (foto) res.json(foto);
    else res.status(204).end();
  });

  return router;
}
