import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth';
import { ApiError } from '../middleware/errors';
import { registry } from '../openapi';
import type { TrofeusConsultaService } from '../trofeus/trofeusConsultaService';
import { ERRORS_AUTH, errorResponse, profileNotFound } from './auth';
import { FamiliaTrofeuSchema } from './trofeus.contract';

registry.registerPath({
  method: 'get',
  path: '/trofeus',
  tags: ['Trofeus'],
  security: [{ BearerSupabase: [] }],
  summary: 'Catàleg i progrés privat de trofeus de l’usuari autenticat',
  description:
    'El progrés actual pot baixar en esborrar una observació; els nivells assolits es conserven. Els textos segueixen Accept-Language (ca, es, en; reserva ca).',
  request: { headers: z.object({ 'Accept-Language': z.string().optional() }) },
  responses: {
    200: {
      description: 'Famílies, nivells i progrés',
      content: { 'application/json': { schema: z.array(FamiliaTrofeuSchema) } },
    },
    404: errorResponse('`profile_not_found`: cal crear el perfil'),
    ...ERRORS_AUTH,
    503: errorResponse('`database_unavailable`: base de dades no configurada'),
  },
});

export function createTrofeusRouter({
  requireUser,
  service,
}: {
  requireUser: RequestHandler;
  service?: TrofeusConsultaService;
}): Router {
  const router = Router();
  router.use(requireUser);
  router.get('/', async (req: Request, res) => {
    const perfilId = (req as AuthenticatedRequest).account?.perfilId;
    if (!perfilId) throw profileNotFound();
    if (!service)
      throw new ApiError(503, 'database_unavailable', 'Els trofeus no estan disponibles');
    res
      .set({ 'Cache-Control': 'no-store', Vary: 'Accept-Language' })
      .json(await service.list(perfilId, req.get('Accept-Language')));
  });
  return router;
}
