import {
  OBJECTIUS_INDEX,
  type ComparacioPunts,
  type CondicionsPunt,
  type IndexMapa,
  type PuntFitxa,
  type PuntsMapaGeoJson,
} from '@talaia/shared';
import { Router } from 'express';
import { z } from 'zod';

import { IndexHoraSchema } from '../index/indexSchemas';
import { ApiError } from '../middleware/errors';
import { ErrorSchema, registry } from '../openapi';
import type { PuntsService } from '../punts/puntsService';

const Lon = z.number().min(-180).max(180);
const Lat = z.number().min(-90).max(90);

/** `minLon,minLat,maxLon,maxLat` en graus WGS84. */
export const BboxSchema = z
  .string()
  .transform((text) =>
    text.split(',').map((part) => (part.trim() === '' ? Number.NaN : Number(part))),
  )
  .pipe(
    z.tuple([Lon, Lat, Lon, Lat], {
      error: 'bbox ha de tenir 4 números: minLon,minLat,maxLon,maxLat',
    }),
  )
  .refine(([minLon, minLat, maxLon, maxLat]) => minLon <= maxLon && minLat <= maxLat, {
    error: 'bbox: el mínim ha de ser menor o igual que el màxim',
  })
  .transform(([minLon, minLat, maxLon, maxLat]) => ({ minLon, minLat, maxLon, maxLat }));

/** `?objectiu=` de `/punts` (TG-273): un dels set objectius amb índex propi (ADR-0041). */
export const ObjectiuMapaSchema = z.enum(OBJECTIUS_INDEX, {
  error: `objectiu ha de ser un de: ${OBJECTIUS_INDEX.join(', ')}`,
});

const QuerySchema = z.object({
  bbox: BboxSchema.optional(),
  objectiu: ObjectiuMapaSchema.optional(),
});

/** L'índex de l'hora en curs (`IndexMapa`): el del mapa i el de cada favorit (TG-169). */
export const IndexMapaSchema: z.ZodType<IndexMapa> = z.object({
  valor: z.number().int().min(0).max(100),
  franja: z.enum(['tap', 'jus', 'ras']),
  deDia: z.boolean().meta({
    description:
      "És de dia: el factor `sol` de la fila del cel estrellat d'aquella hora és 0, per a tots els objectius (ADR-0041). És un fet: per decidir si es pinta en gris, mireu `actiu` (amb `posta_sol`, a l'hora de la posta, `deDia` i `actiu` són tots dos `true`).",
  }),
  actiu: z.boolean().meta({
    description:
      "El fenomen passa a aquella hora (la condició de l'objectiu és més gran que 0, ADR-0041). `false`: no hi ha res a veure, faci el temps que faci (la posta de nit, la pluja d'estels quan no n'hi ha cap, el cel estrellat de dia).",
  }),
});

const Factor = z.number().min(0).max(1);

/** Les condicions de l'hora en curs (`/punts` sense objectiu, TG-273, ADR-0041). */
const CondicionsPuntSchema: z.ZodType<CondicionsPunt> = z
  .object({
    nuvols: Factor.meta({ description: '1 = cel ras; 0 = tapat o plou' }),
    lluna: Factor.meta({ description: '1 = sense Lluna; baixa com més il·luminada i alta és' }),
    foscor: Factor.meta({ description: '1 = cel fosc (contaminació lumínica, SQM)' }),
    humitat: Factor.nullable().meta({
      description: "1 fins al 85 % d'humitat i 0,7 al 100 % (v2); `null` a les files de la v1",
    }),
    deDia: z.boolean().meta({
      description: "És de dia: factor `sol` 0 (Sol sobre l'horitzó o en el crepuscle civil)",
    }),
    foscorEstimada: z.boolean().meta({
      description:
        "El punt no té SQM del mapa de contaminació lumínica: `foscor` és l'estimada i no s'ha de presentar com a mesurada (ADR-0020, ADR-0031)",
    }),
    humitatCorregida: z.boolean().meta({
      description:
        "La humitat s'ha corregit amb l'estació de la XEMA més propera: cal citar el Servei Meteorològic de Catalunya (ADR-0025, ADR-0038)",
    }),
  })
  .meta({
    description:
      "Factors de 0 a 1 de la fila `cel_estrellat` de l'hora en curs, sense la puntuació (1 és el millor en tots).",
  });

const PuntsMapaSchema: z.ZodType<PuntsMapaGeoJson> = z
  .object({
    type: z.literal('FeatureCollection'),
    features: z.array(
      z.object({
        type: z.literal('Feature'),
        geometry: z.object({
          type: z.literal('Point'),
          coordinates: z
            .tuple([z.number(), z.number()])
            .meta({ description: '`[lon, lat]`, WGS84, 6 decimals' }),
        }),
        properties: z.object({
          id: z.string(),
          nom: z.string(),
          municipi: z.string(),
          condicions: CondicionsPuntSchema.nullable().optional().meta({
            description:
              "Només sense `objectiu`: les condicions de l'hora en curs. `null` = encara no s'han calculat.",
          }),
          index: IndexMapaSchema.nullable().meta({
            description:
              "Índex de l'hora en curs de l'`objectiu` (worker horari, TG-99; ADR-0041). `null` = encara no s'ha calculat: marcador gris. **Sense `objectiu` és deprecated**: hi surt el del cel estrellat mentre l'app no enviï l'objectiu (TG-274), i després desapareixerà.",
          }),
        }),
      }),
    ),
  })
  .meta({ id: 'PuntsMapa' });

registry.registerPath({
  method: 'get',
  path: '/punts',
  tags: ['Punts'],
  summary: 'Tots els punts publicats, en un sol GeoJSON per al mapa (ADR-0012)',
  description:
    "Amb `objectiu`, cada punt porta l'índex d'aquell fenomen a l'hora en curs (ADR-0041). Sense, porta les `condicions` (núvols, Lluna, foscor, humitat, de dia) i, de moment, l'`index` del cel estrellat (deprecated, TG-273). Els noms segueixen `Accept-Language` (ca, es, en; reserva ca). Respon amb `ETag`, `Vary: Accept-Language` i `Cache-Control` fins a la propera hora. Amb `If-None-Match` igual a l'`ETag` de la mateixa llengua i el mateix `objectiu`, respon 304 sense cos.",
  request: {
    query: z.object({
      objectiu: ObjectiuMapaSchema.optional().meta({
        description:
          "El fenomen de l'índex. Sense, les condicions del punt i l'índex del cel estrellat (deprecated).",
        example: 'posta_sol',
      }),
      bbox: z.string().optional().meta({
        description:
          'Retalla la col·lecció: `minLon,minLat,maxLon,maxLat`. El mapa no el fa servir.',
        example: '0.15,40.5,3.35,42.9',
      }),
    }),
    headers: z.object({
      'If-None-Match': z.string().optional(),
      'Accept-Language': z.string().optional().meta({ example: 'en-US,en;q=0.9' }),
    }),
  },
  responses: {
    200: {
      description: 'El catàleg de punts publicats',
      headers: z.object({
        ETag: z.string().meta({ description: 'Versió del document' }),
        'Cache-Control': z.string().meta({ example: 'public, max-age=1800' }),
        Vary: z.string().meta({ example: 'Accept-Language' }),
      }),
      content: { 'application/json': { schema: PuntsMapaSchema } },
    },
    304: { description: "El document no ha canviat des de l'`ETag` enviat" },
    400: {
      description: '`bbox` o `objectiu` invàlids (`validation_error`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    503: {
      description: 'Sense accés a la base de dades (`database_unavailable`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});

export const HORES_PER_DEFECTE = 24;
export const HORES_MAX = 48;

const FitxaParamsSchema = z.object({
  id: z
    .uuid({ error: 'id ha de ser un UUID' })
    .meta({ description: 'Id del punt (`properties.id` del GeoJSON del mapa)' }),
});

const FitxaQuerySchema = z.object({
  hores: z.coerce
    .number()
    .int()
    .min(1)
    .max(HORES_MAX)
    .default(HORES_PER_DEFECTE)
    .meta({
      description: `Quantes hores després de l'actual (1–${HORES_MAX})`,
      example: HORES_PER_DEFECTE,
    }),
});

/** La fitxa admet també el fenomen (TG-341); la comparació, no. */
const FitxaObjectiuQuerySchema = FitxaQuerySchema.extend({
  objectiu: ObjectiuMapaSchema.optional().meta({
    description:
      "L'objectiu de l'índex (ADR-0041), el `objectiu` de `GET /recomanacions` o el fenomen del mapa: l'índex i els factors són els d'aquell fenomen. Les hores en què no passa (la posta fora de la seva hora) porten `factors.sol = 0`, com les de dia. Per defecte, el cel estrellat.",
  }),
});

/** Direccions de `horitzo_obert`: les mateixes que admet la restricció de la taula. */
export const DireccioHoritzoSchema = z.enum(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

const PuntFitxaSchema: z.ZodType<PuntFitxa> = z
  .object({
    id: z.string(),
    nom: z.string(),
    municipi: z.string(),
    descripcio: z.string(),
    altitud: z.number().int().nullable().meta({ description: 'Metres sobre el nivell del mar' }),
    horitzoObert: z
      .array(DireccioHoritzoSchema)
      .nullable()
      .meta({ description: "Direccions amb l'horitzó obert (aproximat). `null` si no és clar." }),
    accessibilitat: z.string().nullable(),
    lat: z.number(),
    lon: z.number(),
    sqm: z.number().nullable().meta({
      description:
        'Foscor del cel en mag/arcsec² (SQM, ADR-0020): com més alta, més fosc. `null` si encara no està calculada.',
      example: 21.3,
    }),
    index: z.object({
      actual: IndexHoraSchema.nullable().meta({
        description: "Índex de l'hora en curs. `null` si el worker encara no l'ha calculat.",
      }),
      properesHores: z
        .array(IndexHoraSchema)
        .meta({ description: "Les hores següents, en ordre. Buida si encara no n'hi ha cap." }),
    }),
    valoracio: z
      .object({
        mitjana: z.number().min(1).max(5).meta({ description: 'Amb un decimal', example: 4.3 }),
        total: z.number().int().min(1).meta({ example: 12 }),
      })
      .nullable()
      .meta({
        description:
          'Puntuació del lloc (HU53): mitjana i nombre de les `valoracioLloc` de les observacions, sense dir de qui són. `null` si encara no en té cap.',
      }),
  })
  .meta({ id: 'PuntFitxa' });

registry.registerPath({
  method: 'get',
  path: '/punts/{id}',
  tags: ['Punts'],
  summary: "Fitxa d'un punt publicat amb l'índex actual i el de les properes hores (HU07)",
  description:
    "Nom, descripció i accessibilitat segueixen `Accept-Language` (ca, es, en; reserva ca). `Cache-Control` d'1 minut com a molt, perquè la puntuació del lloc canvia amb cada observació.",
  request: {
    params: FitxaParamsSchema,
    query: FitxaObjectiuQuerySchema,
    headers: z.object({
      'Accept-Language': z.string().optional().meta({ example: 'es-ES,es;q=0.9' }),
    }),
  },
  responses: {
    200: {
      description: 'La fitxa del punt',
      headers: z.object({ 'Cache-Control': z.string().meta({ example: 'public, max-age=60' }) }),
      content: { 'application/json': { schema: PuntFitxaSchema } },
    },
    400: {
      description:
        '`id` no és un UUID, `hores` és fora de rang o `objectiu` és invàlid (`validation_error`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    404: {
      description: 'No hi ha cap punt publicat amb aquest id (`punt_not_found`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    503: {
      description: 'Sense accés a la base de dades (`database_unavailable`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});

const MIN_PUNTS_COMPARACIO = 2;
const MAX_PUNTS_COMPARACIO = 4;

const IDS_ERROR = `ids ha de tenir entre ${MIN_PUNTS_COMPARACIO} i ${MAX_PUNTS_COMPARACIO} UUID diferents, separats per comes`;

/**
 * `?ids=a,b,c`: de 2 a 4 UUID diferents, en minúscules (Postgres els compara sense majúscules i els
 * retorna així). També accepta `?ids=a&ids=b`, que Express llegeix com una llista.
 */
const IdsComparacioSchema = z
  .preprocess(
    (valor) => (Array.isArray(valor) ? valor.join(',') : valor),
    z.string({ error: IDS_ERROR }),
  )
  .transform((text) => text.split(',').map((id) => id.trim().toLowerCase()))
  .pipe(
    z
      .array(z.uuid({ error: 'ids: cada id ha de ser un UUID' }))
      .min(MIN_PUNTS_COMPARACIO, { error: IDS_ERROR })
      .max(MAX_PUNTS_COMPARACIO, { error: IDS_ERROR }),
  )
  .refine((ids) => new Set(ids).size === ids.length, { error: 'ids: hi ha algun punt repetit' });

const ComparacioQuerySchema = FitxaQuerySchema.extend({ ids: IdsComparacioSchema });

const ComparacioPuntsSchema: z.ZodType<ComparacioPunts> = z
  .object({
    hores: z.array(z.iso.datetime()).meta({
      description:
        "L'eix comú: l'hora en curs i les `hores` següents (ISO 8601 en UTC, a l'hora en punt), totes encara que no hi hagi índex",
      example: ['2026-12-01T21:00:00.000Z', '2026-12-01T22:00:00.000Z'],
    }),
    punts: z
      .array(
        z.object({
          id: z.string(),
          nom: z.string(),
          municipi: z.string(),
          lat: z.number(),
          lon: z.number(),
          sqm: z.number().nullable().meta({
            description:
              'Foscor del cel en mag/arcsec² (SQM, ADR-0020). `null` si no està calculada.',
          }),
          index: z.array(IndexHoraSchema.nullable()).meta({
            description:
              "`index[k]` és l'índex de `hores[k]`, o `null` si el worker no l'ha calculat per a aquest punt",
          }),
        }),
      )
      .meta({ description: "Els punts, en l'ordre d'`ids`" }),
  })
  .meta({ id: 'ComparacioPunts' });

registry.registerPath({
  method: 'get',
  path: '/punts/comparacio',
  tags: ['Punts'],
  summary: "Compara l'índex per hores de 2 a 4 punts publicats en una mateixa vista (HU03)",
  description:
    "L'índex de l'hora en curs i de les `?hores=` següents de cada punt, alineat sobre un eix d'hores comú (`null` on no n'hi ha). Els noms segueixen `Accept-Language` (ca, es, en; reserva ca). `Cache-Control` fins a la propera hora.",
  request: {
    query: z.object({
      ids: z.string().meta({
        description: `De ${MIN_PUNTS_COMPARACIO} a ${MAX_PUNTS_COMPARACIO} ids de punts (\`properties.id\` del GeoJSON del mapa) diferents, separats per comes`,
        example: '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d,0b8e6f5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
      }),
      hores: FitxaQuerySchema.shape.hores,
    }),
    headers: z.object({
      'Accept-Language': z.string().optional().meta({ example: 'es-ES,es;q=0.9' }),
    }),
  },
  responses: {
    200: {
      description: "Els punts amb l'índex alineat per hores",
      headers: z.object({ 'Cache-Control': z.string().meta({ example: 'public, max-age=1800' }) }),
      content: { 'application/json': { schema: ComparacioPuntsSchema } },
    },
    400: {
      description:
        '`ids` no té de 2 a 4 UUID diferents o `hores` és fora de rang (`validation_error`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    404: {
      description: 'Algun dels ids no és de cap punt publicat (`punt_not_found`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    503: {
      description: 'Sense accés a la base de dades (`database_unavailable`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});

/**
 * La fitxa es desa com a molt 1 minut: l'índex no canvia fins a la propera hora, però la puntuació
 * del lloc (HU53) sí. Qui ja tenia la fitxa desada triga com a molt 1 minut a veure la mitjana nova.
 */
const FITXA_MAX_AGE_S = 60;

/** Segons fins a la propera hora en punt: el document només canvia un cop per hora. */
export function secondsToNextHour(now = Date.now()): number {
  return 3600 - (Math.floor(now / 1000) % 3600);
}

/** Comparació feble (RFC 9110): Nginx converteix els ETag en `W/"…"` quan comprimeix. */
export function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  const opac = (tag: string) => tag.trim().replace(/^W\//, '');
  return header.split(',').some((tag) => tag.trim() === '*' || opac(tag) === opac(etag));
}

const databaseUnavailable = () =>
  new ApiError(
    503,
    'database_unavailable',
    "L'API no té DATABASE_URL: el catàleg de punts no està disponible",
  );

/** Sense `service` (no hi ha `DATABASE_URL`) les rutes responen 503 `database_unavailable`. */
export function createPuntsRouter(service: PuntsService | undefined): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { bbox, objectiu } = QuerySchema.parse(req.query);
    if (!service) throw databaseUnavailable();
    const { geojson, etag } = await service.getMapDocument(
      bbox,
      req.get('Accept-Language'),
      objectiu,
    );
    res.set({
      ETag: etag,
      'Cache-Control': `public, max-age=${secondsToNextHour()}`,
      Vary: 'Accept-Language',
    });
    if (matchesIfNoneMatch(req.get('If-None-Match'), etag)) {
      res.status(304).end();
      return;
    }
    res.json(geojson);
  });

  // Abans de `/:id`: si no, `comparacio` arribaria com a id i seria un 400.
  router.get('/comparacio', async (req, res) => {
    const { ids, hores } = ComparacioQuerySchema.parse(req.query);
    if (!service) throw databaseUnavailable();
    const comparacio = await service.getComparacio(
      ids,
      hores,
      undefined,
      req.get('Accept-Language'),
    );
    res.set('Vary', 'Accept-Language');
    res.set('Cache-Control', `public, max-age=${secondsToNextHour()}`);
    res.json(comparacio);
  });

  router.get('/:id', async (req, res) => {
    const { id } = FitxaParamsSchema.parse(req.params);
    const { hores, objectiu } = FitxaObjectiuQuerySchema.parse(req.query);
    if (!service) throw databaseUnavailable();
    const fitxa = await service.getFitxa(
      id,
      hores,
      undefined,
      req.get('Accept-Language'),
      objectiu,
    );
    res.set('Vary', 'Accept-Language');
    res.set('Cache-Control', `public, max-age=${Math.min(secondsToNextHour(), FITXA_MAX_AGE_S)}`);
    res.json(fitxa);
  });

  return router;
}
