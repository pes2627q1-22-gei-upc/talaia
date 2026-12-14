import type {
  Esdeveniment,
  EsdevenimentDetall,
  EsdevenimentsResponse,
  ObjectiuCel,
  TipusFenomen,
  UbicacioEsdeveniment,
} from '@talaia/shared';
import { z } from 'zod';

import { ErrorSchema, registry } from '../openapi';
import { TIPUS_FENOMEN } from '../esdeveniments/tipus';

export const TipusFenomenSchema: z.ZodType<TipusFenomen> = z
  .enum(TIPUS_FENOMEN, { error: 'tipus ha de ser una categoria del calendari coneguda' })
  .meta({ id: 'TipusFenomen' });

const UbicacioEsdevenimentSchema: z.ZodType<UbicacioEsdeveniment> = z
  .object({
    nom: z.string().min(1),
    latitud: z.number().min(-90).max(90),
    longitud: z.number().min(-180).max(180),
  })
  .meta({ id: 'UbicacioEsdeveniment' });

const EsdevenimentSchema: z.ZodType<Esdeveniment> = z
  .object({
    id: z.string().min(1),
    tipus: TipusFenomenSchema,
    nom: z.string().min(1),
    inici: z.iso.datetime(),
    fi: z.iso.datetime(),
    maxim: z.iso.datetime().nullable(),
    descripcio: z.string().min(1),
    ubicacio: UbicacioEsdevenimentSchema,
    font: z.string().min(1),
  })
  .meta({ id: 'Esdeveniment' });

export const EsdevenimentsResponseSchema: z.ZodType<EsdevenimentsResponse> = z
  .object({ data: z.array(EsdevenimentSchema) })
  .meta({ id: 'EsdevenimentsResponse' });

const PrecisioTemporalSchema = z.enum(['dia', 'hora', 'minut', 'segon']).meta({
  id: 'PrecisioTemporal',
  description: 'Precisió publicada per la font; dia indica que no es coneix l’hora exacta.',
});

const ObjectiuCelSchema: z.ZodType<ObjectiuCel> = z
  .discriminatedUnion('tipus', [
    z.object({ tipus: z.literal('lluna') }),
    z.object({
      tipus: z.literal('planeta'),
      planeta: z.enum(['mercuri', 'venus', 'mart', 'jupiter', 'saturn']),
    }),
    z.object({
      tipus: z.literal('radiant'),
      ascensioRecta: z.number().min(0).max(360).meta({ description: 'J2000, en graus.' }),
      declinacio: z.number().min(-90).max(90).meta({ description: 'J2000, en graus.' }),
    }),
  ])
  .meta({
    id: 'ObjectiuCel',
    description:
      "Què cal buscar al cel per veure l'esdeveniment: la Lluna, un planeta de la conjunció o " +
      "el radiant d'una pluja d'estels.",
  });

export const EsdevenimentDetallSchema: z.ZodType<EsdevenimentDetall> = z
  .object({
    id: z.string().min(1),
    tipus: TipusFenomenSchema,
    nom: z.string().min(1),
    inici: z.iso.datetime(),
    fi: z.iso.datetime(),
    maxim: z.iso.datetime().nullable(),
    descripcio: z.string().min(1),
    ubicacio: UbicacioEsdevenimentSchema,
    font: z.string().min(1),
    horari: z.object({
      inici: z.iso.datetime(),
      maxim: z.iso.datetime().nullable(),
      fi: z.iso.datetime(),
      precisio: z.object({
        inici: PrecisioTemporalSchema,
        maxim: PrecisioTemporalSchema.nullable(),
        fi: PrecisioTemporalSchema,
      }),
    }),
    explicacio: z.object({
      fenomen: z.string().min(1),
      particularitat: z.string().min(1),
      observacioGeneral: z.string().min(1),
      observacioEsdeveniment: z.string().min(1),
    }),
    objectiuCel: ObjectiuCelSchema.nullable().meta({
      description:
        'Sense res a buscar al cel de nit (un eclipsi de Sol, la lluna nova, una pluja sense radiant), null.',
    }),
  })
  .meta({ id: 'EsdevenimentDetall' });

/** Dies civils de Catalunya; 366 dies inclosos com a màxim, sense paginació en aquest contracte. */
export const EsdevenimentsQuerySchema = z
  .object({
    des_de: z.iso.date({ error: 'des_de ha de ser una data YYYY-MM-DD vàlida' }).meta({
      description: 'Primer dia civil a Europe/Madrid, inclòs.',
    }),
    fins_a: z.iso.date({ error: 'fins_a ha de ser una data YYYY-MM-DD vàlida' }).meta({
      description: 'Últim dia civil a Europe/Madrid, inclòs; màxim 366 dies de consulta.',
    }),
    tipus: TipusFenomenSchema.optional().meta({ description: 'Filtre opcional per tipus.' }),
  })
  .refine(
    ({ des_de, fins_a }) =>
      !z.iso.date().safeParse(des_de).success ||
      !z.iso.date().safeParse(fins_a).success ||
      des_de <= fins_a,
    {
      path: ['fins_a'],
      error: 'fins_a ha de ser igual o posterior a des_de',
    },
  )
  .refine(
    ({ des_de, fins_a }) =>
      !z.iso.date().safeParse(des_de).success ||
      !z.iso.date().safeParse(fins_a).success ||
      Date.parse(fins_a) - Date.parse(des_de) <= 365 * 86_400_000,
    {
      path: ['fins_a'],
      error: "L'interval no pot superar 366 dies civils",
    },
  );

registry.registerComponent('securitySchemes', 'ApiKeyAprop', {
  type: 'apiKey',
  in: 'header',
  name: 'X-API-Key',
  description: "Clau assignada a l'equip Aprop; no s'ha d'incloure en una aplicació client.",
});
registry.registerComponent('securitySchemes', 'BearerSupabase', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: "JWT d'accés de Supabase per a l'app de Talaia (ADR-0023).",
});

/** Contracte compartit per l'OpenAPI i el router d'esdeveniments. */
registry.registerPath({
  method: 'get',
  path: '/esdeveniments',
  operationId: 'listEsdeveniments',
  tags: ['Esdeveniments'],
  summary: "Consulta els esdeveniments astronòmics d'un període",
  description:
    'Les dates són dies civils de Catalunya ' +
    '(Europe/Madrid): [des_de 00:00, fins_a + 1 dia 00:00). Hi entra un esdeveniment si ' +
    'inici < final i fi > començament. La ubicació és el punt publicat amb millor índex ' +
    'horari disponible en la finestra d’observació; sense índex positiu, el punt general ' +
    "d'Àger. No és una garantia meteorològica. Amb JWT, Accept-Language " +
    'selecciona ca, es o en; amb API key el llistat acordat amb Aprop continua en català.',
  security: [{ ApiKeyAprop: [] }, { BearerSupabase: [] }],
  request: {
    query: EsdevenimentsQuerySchema,
    headers: z.object({
      'Accept-Language': z.string().optional().meta({
        example: 'es-ES,es;q=0.9,en;q=0.8',
        description: 'Només s’aplica al llistat amb JWT. Amb API key, català.',
      }),
    }),
  },
  responses: {
    200: {
      description: "Llista d'esdeveniments ordenada per inici ascendent.",
      content: { 'application/json': { schema: EsdevenimentsResponseSchema } },
    },
    400: {
      description: 'Paràmetres invàlids o interval incorrecte.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    401: {
      description: 'Credencial absent o invàlida (API key o JWT).',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    429: {
      description: 'Límit general de Nginx superat (20 peticions per segon i per IP).',
    },
    503: {
      description: 'Base de dades, punt de referència, clau API o validació JWT indisponibles.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    500: {
      description: 'Error intern.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});

registry.registerPath({
  method: 'get',
  path: '/esdeveniments/{id}',
  operationId: 'getEsdeveniment',
  tags: ['Esdeveniments'],
  summary: "Consulta el detall d'un esdeveniment astronòmic",
  description:
    'Retorna l’explicació del fenomen i de la seva ocurrència, recomanacions d’observació i ' +
    'horari en instants UTC amb la precisió coneguda. Accept-Language selecciona ca, es o en ' +
    'quan hi ha traducció disponible; els camps sense traducció es retornen en català.',
  security: [{ ApiKeyAprop: [] }, { BearerSupabase: [] }],
  request: {
    params: z.object({
      id: z.string().min(1).meta({ description: 'Identificador públic de l’esdeveniment.' }),
    }),
    headers: z.object({
      'Accept-Language': z.string().optional().meta({
        example: 'es-ES,es;q=0.9,en;q=0.8',
        description: 'Idiomes preferits. Suporta ca, es i en; per defecte o fallback, ca.',
      }),
    }),
  },
  responses: {
    200: {
      description: 'Fitxa detallada de l’esdeveniment.',
      content: { 'application/json': { schema: EsdevenimentDetallSchema } },
    },
    400: {
      description: 'Identificador invàlid.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    401: {
      description: 'Credencial absent o invàlida (API key o JWT).',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    404: {
      description: 'No existeix cap esdeveniment publicable amb aquest identificador.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    429: {
      description: 'Límit general de Nginx superat (20 peticions per segon i per IP).',
    },
    503: {
      description: 'Base de dades, punt de referència, clau API o validació JWT indisponibles.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    500: {
      description: 'Dades incompletes o error intern.',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});
