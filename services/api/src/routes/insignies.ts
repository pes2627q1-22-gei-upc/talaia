import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../middleware/auth';
import { ApiError } from '../middleware/errors';
import { registry } from '../openapi';
import type { InsigniesConsultaService } from '../trofeus/insigniesConsultaService';
import { ERRORS_AUTH, errorResponse, profileNotFound } from './auth';
import { InsigniesRespostaSchema } from './trofeus.contract';

registry.registerPath({
  method: 'get',
  path: '/insignies',
  tags: ['Trofeus'],
  security: [{ BearerSupabase: [] }],
  summary: 'Insígnies descobertes pel perfil autenticat',
  description:
    'Només es retornen les insígnies descobertes. Les edicions anuals compten com un sol tipus.',
  request: { headers: z.object({ 'Accept-Language': z.string().optional() }) },
  responses: {
    200: {
      description: 'Totals i insígnies descobertes',
      content: { 'application/json': { schema: InsigniesRespostaSchema } },
    },
    404: errorResponse('`profile_not_found`: cal crear el perfil'),
    ...ERRORS_AUTH,
    503: errorResponse('`database_unavailable`: base de dades no configurada'),
  },
});

export function createInsigniesRouter({
  requireUser,
  service,
}: {
  requireUser: RequestHandler;
  service?: InsigniesConsultaService;
}): Router {
  const router = Router();
  router.use(requireUser);
  router.get('/', async (req: Request, res) => {
    const perfilId = (req as AuthenticatedRequest).account?.perfilId;
    if (!perfilId) throw profileNotFound();
    if (!service)
      throw new ApiError(503, 'database_unavailable', 'Les insígnies no estan disponibles');
    res
      .set({ 'Cache-Control': 'no-store', Vary: 'Accept-Language' })
      .json(await service.list(perfilId, req.get('Accept-Language')));
  });
  return router;
}
