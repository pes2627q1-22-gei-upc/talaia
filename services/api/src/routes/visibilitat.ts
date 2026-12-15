import type { ConsultaVisibilitat, VisibilitatUbicacio } from '@talaia/shared';
import { Router } from 'express';
import { z } from 'zod';

import { IndexHoraSchema } from '../index/indexSchemas';
import { ApiError } from '../middleware/errors';
import { ErrorSchema, registry } from '../openapi';
import {
  HORES_CONSULTABLES,
  MAX_ANTIGUITAT_STALE_MS,
  MAX_PREVISIONS_PER_CLIENT,
  MAX_PREVISIONS_PER_HORA,
  RADI_SQM_M,
  type VisibilitatService,
} from '../visibilitat/visibilitatService';
import { HORES_MAX, ObjectiuMapaSchema, secondsToNextHour } from './punts';
import { numeroAmb, senseBuits, type Numero } from './query';

/** La query de la ruta (ADR-0011): la mateixa definició valida (`z.coerce`) i documenta. */
const queryShape = (numero: Numero) =>
  z.object({
    lat: numero('lat ha de ser un número entre -90 i 90', { min: -90, max: 90 }).meta({
      description: 'Latitud del lloc (WGS84)',
      example: 41.9522,
    }),
    lon: numero('lon ha de ser un número entre -180 i 180', { min: -180, max: 180 }).meta({
      description: 'Longitud del lloc (WGS84)',
      example: 1.5237,
    }),
    hora: z.iso
      .datetime({
        offset: true,
        error: 'hora ha de ser un instant ISO 8601 amb zona, com 2026-11-12T21:00:00Z',
      })
      .optional()
      .meta({
        description: `Instant ISO 8601 amb zona; compta l'hora que el conté (en UTC). Des de l'hora en curs fins a ${HORES_CONSULTABLES} hores endavant. Per defecte, ara.`,
        example: '2026-11-12T21:00:00Z',
      }),
    hores: numero(`hores ha de ser un nombre enter de 1 a ${HORES_MAX}`, {
      min: 1,
      max: HORES_MAX,
      int: true,
    })
      .optional()
      .meta({
        description: `Quantes hores després de \`hora\` es volen també (1–${HORES_MAX}), com a la fitxa d'un punt. La resposta porta \`properesHores\`; compta com una sola consulta per al límit. Per defecte, cap.`,
        example: 24,
      }),
    objectiu: ObjectiuMapaSchema.optional().meta({
      description:
        "El fenomen de l'índex (ADR-0041, TG-341), el mateix càlcul que el worker per als punts amb l'horitzó pla: `posta_sol`, `sortida_sol`, `eclipsi`… Les hores en què no passa porten `factors.sol = 0`, i els factors són els de `FactorsIndex` (a la posta, la sortida i l'eclipsi, sense `foscor` ni `lluna`). `deDia` continua sent el Sol del cel estrellat. La pluja d'estels i l'eclipsi necessiten el calendari: sense base de dades, 503. Per defecte, el cel estrellat.",
      example: 'posta_sol',
    }),
  });

const QueryDoc = queryShape(numeroAmb(z.number));

const QuerySchema: z.ZodType<ConsultaVisibilitat> = z.preprocess(
  senseBuits,
  queryShape(numeroAmb(z.coerce.number)),
);

// Tipat amb el tipus compartit: si l'esquema i @talaia/shared divergeixen, no compila.
const VisibilitatSchema: z.ZodType<VisibilitatUbicacio> = z
  .object({
    lat: z.number().meta({
      description: 'On s’ha calculat: la latitud consultada, arrodonida a 0,01° (~1 km)',
      example: 41.95,
    }),
    lon: z.number().meta({
      description: 'On s’ha calculat: la longitud consultada, arrodonida a 0,01° (~1 km)',
      example: 1.52,
    }),
    sqm: z
      .number()
      .nullable()
      .meta({
        description: `Foscor del cel (SQM, mag/arcsec²) que s'ha fet servir: la del punt publicat més proper, si n'hi ha un a ${RADI_SQM_M / 1000} km o menys. Només es dona per mesurada si el punt és a la mateixa cel·la; si és d'una de veïna, \`index.foscorEstimada\` és cert. \`null\`: cap punt prou a prop, foscor estimada.`,
        example: null,
      }),
    index: IndexHoraSchema,
    deDia: z.boolean().meta({
      description:
        "El Sol encara no s'ha post (factor `sol` 0): l'índex és 0 per l'hora, no pel cel",
    }),
    properesHores: z
      .array(IndexHoraSchema)
      .optional()
      .meta({
        description: `Només amb \`hores\`: l'índex de les hores següents a la demanada, en ordre. Les que queden més enllà de la previsió o de les ${HORES_CONSULTABLES} h consultables no hi són.`,
      }),
  })
  .meta({ id: 'VisibilitatUbicacio' });

registry.registerPath({
  method: 'get',
  path: '/visibilitat',
  tags: ['Visibilitat'],
  summary:
    "Índex de visibilitat d'una ubicació qualsevol de Catalunya en una hora i, si es demana, en les següents (HU05, HU52)",
  description:
    "Calcula al moment l'índex (v2, ADR-0038) d'un lloc del mapa que no és al catàleg (ADR-0031): la previsió d'Open-Meteo de la cel·la de 0,01°, " +
    "les efemèrides de l'hora i la foscor del punt publicat més proper. " +
    "Amb `hores` (HU52), també l'índex de les hores següents (`properesHores`), de la mateixa previsió: compta com una sola consulta. " +
    "La previsió de cada cel·la es guarda en memòria fins al minut 5 de l'hora següent: una segona consulta del mateix lloc, de qualsevol hora, surt de la memòria cau (`X-Cache: HIT`). " +
    `Si Open-Meteo falla, se serveix la previsió caducada de la cel·la, si en fa menys de ${MAX_ANTIGUITAT_STALE_MS / 3_600_000} h (\`X-Cache: STALE\`). ` +
    `Com a molt ${MAX_PREVISIONS_PER_CLIENT} consultes noves a Open-Meteo per client i hora, i ${MAX_PREVISIONS_PER_HORA} en total. ` +
    '`Cache-Control` privat fins a la propera hora: la consulta porta la ubicació de qui la fa.',
  request: { query: QueryDoc },
  responses: {
    200: {
      description: "L'índex de l'hora al lloc consultat",
      headers: z.object({
        'Cache-Control': z.string().meta({ example: 'private, max-age=1800' }),
        'X-Cache': z.enum(['HIT', 'MISS', 'STALE']).meta({
          description:
            '`HIT`: aquesta petició no ha cridat Open-Meteo (la previsió ja hi era o l’ha portada una petició simultània); `MISS`: l’ha demanada; `STALE`: Open-Meteo ha fallat i és la caducada.',
        }),
      }),
      content: { 'application/json': { schema: VisibilitatSchema } },
    },
    400: {
      description: 'Paràmetres invàlids (`validation_error`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    422: {
      description: `La ubicació és fora de Catalunya (\`fora_de_catalunya\`) o l'hora no és entre l'hora en curs i ${HORES_CONSULTABLES} hores endavant (\`hora_sense_previsio\`)`,
      content: { 'application/json': { schema: ErrorSchema } },
    },
    429: {
      description: `El client ja ha fet ${MAX_PREVISIONS_PER_CLIENT} consultes noves aquesta hora (\`too_many_requests\`). \`Retry-After\` diu quants segons falten per a l'hora següent.`,
      headers: z.object({ 'Retry-After': z.string().meta({ example: '1800' }) }),
      content: { 'application/json': { schema: ErrorSchema } },
    },
    503: {
      description:
        "Open-Meteo no respon o s'ha arribat al màxim de consultes d'aquesta hora (`meteo_unavailable`), i no hi ha cap previsió caducada de la cel·la per servir; o, amb `objectiu` `pluja_estels` o `eclipsi`, no es pot llegir el calendari (`database_unavailable`)",
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});

/** Sense `service`, la ruta respon 503 `meteo_unavailable`. */
export function createVisibilitatRouter(service: VisibilitatService | undefined): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const consulta = QuerySchema.parse(req.query);
    if (!service) {
      throw new ApiError(
        503,
        'meteo_unavailable',
        "L'API no té configurat el càlcul de la visibilitat al moment",
      );
    }
    // `req.ip`: l'adreça del client que Nginx afegeix a X-Forwarded-For (`trust proxy` a app.ts).
    const { resposta, cache } = await service.getVisibilitat(consulta, req.ip);
    // `private`: la URL porta la ubicació de l'usuari, i cap memòria cau compartida no l'ha de desar.
    res.set({ 'Cache-Control': `private, max-age=${secondsToNextHour()}`, 'X-Cache': cache });
    res.json(resposta);
  });

  return router;
}
