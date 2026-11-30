import type { DecisioModeracioPunt, PuntPendent } from '@talaia/shared';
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

const databaseUnavailable = () =>
  new ApiError(
    503,
    'database_unavailable',
    "L'API no té DATABASE_URL: la moderació no està disponible",
  );

/**
 * `/admin/moderacio` (HU40, TG-220). No posa l'autenticació: el munta `createAdminRouter`, després
 * de `requireUser` i `requireAdmin`. Sense `service` (no hi ha `DATABASE_URL`), les rutes responen 503.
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

  return router;
}
