import { Router } from 'express';
import { z } from 'zod';
import {
  CanvisAdminSchema,
  CodiSchema,
  DadesBase,
  NouAdminSchema,
} from '../esdeveniments/adminSchema';
import type { EsdevenimentsAdminService } from '../esdeveniments/esdevenimentsAdminService';
import { ApiError } from '../middleware/errors';
import { registry } from '../openapi';
import { ERRORS_AUTH, errorResponse } from './auth';

const errors = {
  ...ERRORS_AUTH,
  403: errorResponse('`forbidden` o `account_blocked`'),
  503: errorResponse('`database_unavailable`'),
};
const event = DadesBase.extend({
  codi: CodiSchema,
  detallCalcul: z.unknown(),
  dataActualitzacio: z.iso.datetime(),
}).meta({ id: 'EsdevenimentAdmin' });
const response = (schema: z.ZodType, description: string) => ({
  description,
  content: { 'application/json': { schema } },
});
const params = z.object({ id: CodiSchema });
const body = (schema: z.ZodType) => ({
  required: true,
  content: { 'application/json': { schema } },
});
registry.registerPath({
  method: 'get',
  path: '/admin/esdeveniments/opcions',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Fenòmens, fonts i mètodes disponibles',
  responses: {
    200: response(
      z.object({
        fenomens: z.array(z.object({ codi: z.string(), tipus: z.string(), nom: z.string() })),
        fonts: z.array(
          z.object({
            codi: z.string(),
            organitzacio: z.string(),
            titol: z.string(),
            url: z.string(),
            anyPublicacio: z.number().nullable(),
          }),
        ),
        metodesCalcul: z.array(z.string()),
      }),
      'Opcions del calendari',
    ),
    ...errors,
  },
});
registry.registerPath({
  method: 'get',
  path: '/admin/esdeveniments',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Llista les ocurrències, incloses les retirades',
  responses: { 200: response(z.array(event), 'Ocurrències'), ...errors },
});
registry.registerPath({
  method: 'post',
  path: '/admin/esdeveniments',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Crea una ocurrència',
  request: { body: body(NouAdminSchema) },
  responses: {
    201: response(event, 'Creada'),
    400: errorResponse('`validation_error`'),
    409: errorResponse('`event_already_exists`'),
    422: errorResponse('Fenomen, font o mètode inexistent'),
    ...errors,
  },
});
registry.registerPath({
  method: 'get',
  path: '/admin/esdeveniments/{id}',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Detall administratiu',
  request: { params },
  responses: {
    200: response(event, 'Ocurrència'),
    400: errorResponse('`validation_error`'),
    404: errorResponse('`event_not_found`'),
    ...errors,
  },
});
registry.registerPath({
  method: 'patch',
  path: '/admin/esdeveniments/{id}',
  tags: ['Admin'],
  security: [{ BearerSupabase: [] }],
  summary: 'Edita, retira o torna a publicar una ocurrència',
  request: { params, body: body(CanvisAdminSchema) },
  responses: {
    200: response(event, 'Actualitzada'),
    400: errorResponse('`validation_error`'),
    404: errorResponse('`event_not_found`'),
    422: errorResponse('Fenomen, font o mètode inexistent'),
    ...errors,
  },
});

export function createAdminEsdevenimentsRouter(service?: EsdevenimentsAdminService) {
  const router = Router();
  const servei = () => {
    if (!service)
      throw new ApiError(503, 'database_unavailable', 'El calendari no està disponible');
    return service;
  };
  router.get('/opcions', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await servei().options());
  });
  router.get('/', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await servei().list());
  });
  router.post('/', async (req, res) => {
    const nou = NouAdminSchema.parse(req.body ?? {});
    const result = await servei().create(nou);
    res
      .status(201)
      .location(`${req.baseUrl}/${result.codi}`)
      .set('Cache-Control', 'no-store')
      .json(result);
  });
  router.get('/:id', async (req, res) => {
    const { id } = params.parse(req.params);
    res.set('Cache-Control', 'no-store').json(await servei().get(id));
  });
  router.patch('/:id', async (req, res) => {
    const { id } = params.parse(req.params);
    const canvis = CanvisAdminSchema.parse(req.body ?? {});
    res.set('Cache-Control', 'no-store').json(await servei().update(id, canvis));
  });
  return router;
}
