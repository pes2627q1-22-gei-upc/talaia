import {
  MAX_FOTOS_GALERIA,
  MAX_FOTOS_PENDENTS,
  MAX_FOTOS_PUNT,
  TIPUS_FOTO_PUNT,
  type FotoPunt,
  type FotoPuntNova,
  type PujadaFotoPunt,
} from '@talaia/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';

import type { FotosPuntService } from '../fotosPunt/fotosPuntService';
import { ApiError } from '../middleware/errors';
import { registry } from '../openapi';
import { ERRORS_AUTH, errorResponse } from './auth';
import { currentPerfilId } from './observacions';

export type FotosPuntRouterOptions = {
  /** `requireAuth` amb `accountStatus`: JWT vàlid i compte no bloquejat (`routes/index.ts`). */
  requireUser: RequestHandler;
  /** Sense `DATABASE_URL` no n'hi ha, i la ruta respon 503 `database_unavailable`. */
  service?: FotosPuntService;
};

const ParamsSchema = z.object({
  id: z.uuid({ error: 'id ha de ser un UUID' }).meta({
    description: 'Id del punt (`properties.id` del GeoJSON del mapa)',
  }),
});

/** Estricte: un camp desconegut (per exemple un `perfilId`) és un 400. L'usuari surt del JWT. */
const FotoPuntNovaSchema: z.ZodType<FotoPuntNova> = z
  .strictObject({
    tipus: z
      .enum(TIPUS_FOTO_PUNT, { error: `tipus ha de ser un de: ${TIPUS_FOTO_PUNT.join(', ')}` })
      .meta({
        description:
          'Tipus del fitxer; en fixa l’extensió. Els mateixos que el bucket: sense HEIC, que la web de moderació no pot mostrar.',
      }),
  })
  .meta({ id: 'FotoPuntNova' });

const PujadaFotoPuntSchema: z.ZodType<PujadaFotoPunt> = z
  .object({
    fotoId: z.string(),
    ordre: z
      .number()
      .int()
      .min(0)
      .max(MAX_FOTOS_PUNT - 1)
      .meta({
        description: `Posició entre les fotos de l’usuari en aquest punt (0–${MAX_FOTOS_PUNT - 1})`,
      }),
    path: z.string().meta({ example: '<punt>/<foto>.jpg' }),
    token: z.string().meta({
      description:
        "Per a `supabase.storage.from('fotos-punts').uploadToSignedUrl(path, token, fitxer)`. Val 2 h.",
    }),
    estat: z.enum(['PENDENT', 'APROVADA', 'REBUTJADA']).meta({
      description: 'Sempre `PENDENT`: la foto no surt a la fitxa fins que un moderador l’aprova',
    }),
  })
  .meta({ id: 'PujadaFotoPunt' });

const FotoPuntSchema: z.ZodType<FotoPunt> = z
  .object({
    id: z.string(),
    url: z.string().meta({
      description: 'URL signada del bucket privat `fotos-punts`; val 1 h',
    }),
    dataCreacio: z.iso.datetime(),
  })
  .meta({ id: 'FotoPunt' });

/**
 * La resposta es pot desar 5 minuts: les URL signades valen 1 h, i una còpia de la memòria cau
 * sempre en té 55 minuts com a mínim. Una foto aprovada surt com a molt 5 minuts més tard.
 */
const GALERIA_MAX_AGE_S = 5 * 60;

registry.registerPath({
  method: 'get',
  path: '/punts/{id}/fotos',
  tags: ['Punts'],
  summary: 'Fotos aprovades d’un punt publicat (HU31)',
  description: `Pública. Les ${MAX_FOTOS_GALERIA} fotos aprovades més noves del punt, de la més nova a la més antiga, amb una URL signada d’1 h del bucket privat \`fotos-punts\` (ADR-0039). No surten les pendents ni les rebutjades, ni qui les ha pujat. Respon amb \`Cache-Control: public, max-age=${GALERIA_MAX_AGE_S}\`: una còpia desada sempre porta URL vàlides 55 minuts més.`,
  request: { params: ParamsSchema },
  responses: {
    200: {
      description: 'Les fotos aprovades (pot ser una llista buida)',
      headers: z.object({
        'Cache-Control': z.string().meta({ example: `public, max-age=${GALERIA_MAX_AGE_S}` }),
      }),
      content: { 'application/json': { schema: z.array(FotoPuntSchema) } },
    },
    400: errorResponse('`validation_error`: l’`id` no és un UUID'),
    404: errorResponse('`punt_not_found`: no hi ha cap punt publicat amb aquest `id`'),
    503: errorResponse(
      '`database_unavailable`: l’API no té `DATABASE_URL`; `storage_unavailable`: Supabase Storage no respon o l’API no en té la clau',
    ),
  },
});

registry.registerPath({
  method: 'post',
  path: '/punts/{id}/fotos',
  tags: ['Punts'],
  security: [{ BearerSupabase: [] }],
  summary: 'Demana la pujada d’una foto a un punt, pendent de moderació (HU30)',
  description:
    'Només a un punt publicat. Cada usuari pot tenir com a molt `MAX_FOTOS_PUNT` (5) fotos a cada punt i `MAX_FOTOS_PENDENTS` (20) pendents de moderació entre tots els punts. El fitxer no viatja aquí: l’app el puja directament al bucket privat `fotos-punts` amb el `token` (ADR-0039), com a molt de 5 MB. Una foto que no s’ha pujat al cap de 2 h s’esborra i deixa la posició lliure.',
  request: {
    params: ParamsSchema,
    body: { required: true, content: { 'application/json': { schema: FotoPuntNovaSchema } } },
  },
  responses: {
    201: {
      description: 'La pujada de la foto, pendent de moderació',
      content: { 'application/json': { schema: PujadaFotoPuntSchema } },
    },
    400: errorResponse('`validation_error`: l’`id` o el tipus de fitxer no són vàlids'),
    404: errorResponse(
      '`punt_not_found`: no hi ha cap punt publicat amb aquest `id`; `profile_not_found`: l’usuari encara no té perfil (cal `POST /perfil`)',
    ),
    409: errorResponse(
      `\`photo_limit_reached\`: l’usuari ja té ${MAX_FOTOS_PUNT} fotos en aquest punt; \`pending_photo_limit_reached\`: ja en té ${MAX_FOTOS_PENDENTS} de pendents de moderació`,
    ),
    ...ERRORS_AUTH,
    503: errorResponse(
      'No es pot validar el JWT de Supabase; `database_unavailable`: l’API no té `DATABASE_URL`; `storage_unavailable`: Supabase Storage no respon o l’API no en té la clau',
    ),
  },
});

/**
 * `/api/v1/punts/{id}/fotos`: `GET` és la galeria pública de les aprovades (HU31, TG-218) i `POST`,
 * les fotos que l'usuari puja a un punt (HU30, TG-216).
 */
export function createFotosPuntRouter({ requireUser, service }: FotosPuntRouterOptions): Router {
  const router = Router();

  const servei = () => {
    if (!service) {
      throw new ApiError(
        503,
        'database_unavailable',
        "L'API no té DATABASE_URL: les fotos dels punts no estan disponibles",
      );
    }
    return service;
  };

  router.get('/:id/fotos', async (req, res) => {
    const { id } = ParamsSchema.parse(req.params);
    const fotos = await servei().listAprovades(id);
    res.set('Cache-Control', `public, max-age=${GALERIA_MAX_AGE_S}`).json(fotos);
  });

  // `requireUser` només en aquesta ruta: el router es munta a `/punts`, que té rutes públiques.
  router.post('/:id/fotos', requireUser, async (req, res) => {
    const { id } = ParamsSchema.parse(req.params);
    const foto = FotoPuntNovaSchema.parse(req.body ?? {});
    const perfilId = currentPerfilId(req);
    const service = servei();
    // Un token de pujada: cap memòria cau no l'ha de desar.
    res
      .set('Cache-Control', 'no-store')
      .status(201)
      .json(await service.addFoto(perfilId, id, foto));
  });

  return router;
}
