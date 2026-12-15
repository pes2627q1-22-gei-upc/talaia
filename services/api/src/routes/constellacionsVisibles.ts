import { ALCADA_MINIMA_VISIBLE } from '@talaia/index';
import type { ConstellacioVisible, ConstellacionsVisibles } from '@talaia/shared';
import { Router } from 'express';
import { z } from 'zod';

import {
  NITS_ENDAVANT,
  type ConsultaConstellacions,
  type ConstellacionsService,
} from '../constellacions/constellacionsService';
import { NightSchema } from '../index/night';
import { ErrorSchema, registry } from '../openapi';
import { numeroAmb, senseBuits, type Numero } from './query';

/** La query de la ruta (ADR-0011): la mateixa definició valida (`z.coerce`) i documenta. */
const queryShape = (numero: Numero) =>
  z.object({
    lat: numero('lat ha de ser un número entre -90 i 90', { min: -90, max: 90 }).meta({
      description: "Latitud de l'usuari (WGS84)",
      example: 42.0244,
    }),
    lon: numero('lon ha de ser un número entre -180 i 180', { min: -180, max: 180 }).meta({
      description: "Longitud de l'usuari (WGS84)",
      example: 0.7364,
    }),
    nit: NightSchema.optional().meta({
      description: `La nit, \`YYYY-MM-DD\` (el dia del vespre), de la nit anterior a la que toca fins a ${NITS_ENDAVANT} nits vista (fora d'aquest marge, 400). Per defecte, la que toca: a partir de les 06:00 locals, la que ve; abans, la que s'acaba.`,
      example: '2026-11-30',
    }),
  });

const QueryDoc = queryShape(numeroAmb(z.number));

const QuerySchema: z.ZodType<ConsultaConstellacions> = z.preprocess(
  senseBuits,
  queryShape(numeroAmb(z.coerce.number)),
);

const Instant = z.string().meta({ example: '2026-11-30T22:53:00.000Z' });

// Tipats amb els tipus compartits: si l'esquema i @talaia/shared divergeixen, no compila.
const ConstellacioVisibleSchema: z.ZodType<ConstellacioVisible> = z
  .object({
    codi: z.string().meta({
      description: 'Abreviatura de la IAU (tres lletres): la clau del catàleg de constel·lacions',
      example: 'Per',
    }),
    nomLlati: z
      .string()
      .meta({ description: 'Nom oficial de la IAU, en llatí', example: 'Perseus' }),
    alcadaMaxima: z.number().meta({
      description: 'Alçada més gran del centre durant la foscor, en graus (geomètrica)',
      example: 87.5,
    }),
    azimut: z.number().meta({
      description: 'Azimut del centre en aquell moment, en graus (0 = nord, 90 = est)',
      example: 358.5,
    }),
    horaMaxima: Instant.meta({ description: 'Quan és més alta (UTC, al minut)' }),
    visibleDes: Instant.meta({
      description:
        'Inici de la franja contínua que conté `horaMaxima`: fins a `visibleFins`, el centre no baixa de `alcadaMinima`',
    }),
    visibleFins: Instant.meta({
      description: 'Fi de la franja contínua que conté `horaMaxima`',
    }),
    franges: z.array(z.object({ des: Instant, fins: Instant })).meta({
      description:
        'Totes les franges contínues en què el centre és prou alt, en ordre. N’hi ha dues quan es pon a mitja nit i torna a sortir abans de l’alba',
    }),
  })
  .meta({ id: 'ConstellacioVisible' });

const ConstellacionsVisiblesSchema: z.ZodType<ConstellacionsVisibles> = z
  .object({
    nit: z.string().meta({ example: '2026-11-30' }),
    lat: z.number().meta({
      description: "On s'ha calculat: la latitud consultada, arrodonida a 0,01° (~1 km)",
      example: 42.02,
    }),
    lon: z.number().meta({
      description: "On s'ha calculat: la longitud consultada, arrodonida a 0,01° (~1 km)",
      example: 0.74,
    }),
    foscor: z.object({ inici: Instant, fi: Instant }).meta({
      description:
        'La part fosca de la nit: del final del crepuscle nàutic (Sol a −12°) al començament del de l’endemà',
    }),
    alcadaMinima: z.number().meta({
      description: 'Alçada mínima del centre, en graus, per comptar com a visible',
      example: ALCADA_MINIMA_VISIBLE,
    }),
    constellacions: z
      .array(ConstellacioVisibleSchema)
      .meta({ description: 'Les visibles, de la més alta a la més baixa' }),
  })
  .meta({ id: 'ConstellacionsVisibles' });

registry.registerPath({
  method: 'get',
  path: '/constellacions/visibles',
  tags: ['Constel·lacions'],
  summary: 'Constel·lacions visibles una nit des d’una ubicació de Catalunya (HU32)',
  description:
    'Calcula amb Astronomy Engine, sense fonts externes, quines de les 88 constel·lacions de la IAU tenen el centre ' +
    `a ${ALCADA_MINIMA_VISIBLE}° o més d'alçada en algun moment de la foscor, amb l'hora en què són més altes i cap on cal mirar. ` +
    'El centre és la mitjana de l’àrea de la constel·lació segons els límits oficials de la IAU. ' +
    'El mite, les curiositats i el nom en ca/es/en són al catàleg, que s’hi uneix pel `codi`. ' +
    'El resultat de cada cel·la de 0,01° i nit es guarda en memòria. `Cache-Control` privat: la consulta porta la ubicació de qui la fa.',
  request: { query: QueryDoc },
  responses: {
    200: {
      description: 'Les constel·lacions visibles aquella nit des de la ubicació',
      headers: z.object({
        'Cache-Control': z.string().meta({ example: 'private, max-age=3600' }),
      }),
      content: { 'application/json': { schema: ConstellacionsVisiblesSchema } },
    },
    400: {
      description: 'Paràmetres invàlids (`validation_error`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
    422: {
      description: 'La ubicació és fora de Catalunya (`fora_de_catalunya`)',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
});

/** Una hora: el resultat d'una nit no canvia, però sense `nit` la que toca sí. */
const MAX_AGE_S = 3_600;

export function createConstellacionsVisiblesRouter(service: ConstellacionsService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const consulta = QuerySchema.parse(req.query);
    const resposta = await service.getVisibles(consulta);
    // `private`: la URL porta la ubicació de l'usuari, i cap memòria cau compartida no l'ha de desar.
    res.set('Cache-Control', `private, max-age=${MAX_AGE_S}`);
    res.json(resposta);
  });

  return router;
}
