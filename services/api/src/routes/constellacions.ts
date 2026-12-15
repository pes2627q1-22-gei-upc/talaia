import { Router } from 'express';
import { z } from 'zod';
import type { CatalegConstellacionsService } from '../catalegConstellacions/constellacionsService';
import { ApiError } from '../middleware/errors';
import { ErrorSchema, registry } from '../openapi';

const Resum = z.object({ codi: z.string(), nom: z.string() });
const Font = z.object({
  titol: z.string(),
  autoria: z.string(),
  url: z.string(),
  llicencia: z.string(),
  urlLlicencia: z.string(),
  canvis: z.string(),
});
const Fitxa = Resum.extend({ descripcio: z.string().nullable(), font: Font.nullable() });
const headers = z.object({ 'Accept-Language': z.string().optional() });
const error = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorSchema } },
});

registry.registerPath({
  method: 'get',
  path: '/constellacions',
  tags: ['Constel·lacions'],
  summary: 'Catàleg de constel·lacions',
  request: { headers },
  responses: {
    200: {
      description: 'Codis i noms localitzats',
      content: { 'application/json': { schema: z.array(Resum) } },
    },
    503: error('Base de dades no disponible'),
  },
});
registry.registerPath({
  method: 'get',
  path: '/constellacions/{codi}',
  tags: ['Constel·lacions'],
  summary: 'Fitxa d’una constel·lació',
  request: { headers, params: z.object({ codi: z.string() }) },
  responses: {
    200: { description: 'Fitxa localitzada', content: { 'application/json': { schema: Fitxa } } },
    404: error('Constel·lació inexistent'),
    503: error('Base de dades no disponible'),
  },
});

export function createConstellacionsRouter(service?: CatalegConstellacionsService): Router {
  const router = Router();
  const unavailable = () =>
    new ApiError(503, 'database_unavailable', 'El catàleg no està disponible');
  router.get('/', async (req, res) => {
    if (!service) throw unavailable();
    res.vary('Accept-Language').json(await service.list(req.get('Accept-Language')));
  });
  router.get('/:codi', async (req, res, next) => {
    // TG-209 reserva aquest segment per al càlcul de visibilitat.
    if (req.params.codi === 'visibles') return next('route');
    if (!service) throw unavailable();
    const codi = req.params.codi;
    if (typeof codi !== 'string') throw new ApiError(400, 'validation_error', 'Codi invàlid');
    res.vary('Accept-Language').json(await service.get(codi, req.get('Accept-Language')));
  });
  return router;
}
