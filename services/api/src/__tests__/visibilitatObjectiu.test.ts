import type { Coordenades, OpenMeteoClient } from '@talaia/index';
import type { IndexHora, PrevisioMeteoHora } from '@talaia/shared';
import request from 'supertest';

import { createApp } from '../app';
import { createVisibilitatService, type VisibilitatDeps } from '../visibilitat/visibilitatService';

const HORA_MS = 3_600_000;

/** 4 dies de previsió amb el cel ras des de les 00:00 UTC d'avui. */
function previsio(): PrevisioMeteoHora[] {
  const inici = Math.floor(Date.now() / 86_400_000) * 86_400_000;
  return Array.from({ length: 96 }, (_, i) => ({
    hora: new Date(inici + i * HORA_MS).toISOString(),
    nuvolsTotal: 0,
    nuvolsBaixos: 0,
    nuvolsMitjans: 0,
    nuvolsAlts: 0,
    humitat: 70,
    visibilitat: 30_000,
    temperatura: 3,
    puntRosada: -2,
    precipitacio: 0,
    probabilitatPrecipitacio: 0,
    ventVelocitat: 5,
    ventRafegues: 10,
    ventDireccio: 0,
  }));
}

function appAmb(opcions: Partial<VisibilitatDeps> = {}) {
  const meteo: OpenMeteoClient = {
    previsio: jest.fn(async (llocs: Coordenades[]) => llocs.map(() => previsio())),
  };
  return createApp({
    visibilitat: createVisibilitatService({
      meteo,
      sqmProper: async (lloc) => ({ ...lloc, sqm: 21.56 }),
      ...opcions,
    }),
  });
}

// Montsec: a les 48 hores hi ha almenys una posta (amb l'horitzó pla, cada vespre).
const LLOC = { lat: '42.0244', lon: '0.7364' };

describe('GET /api/v1/visibilitat?objectiu= (TG-341)', () => {
  it('posta_sol: només les hores de la posta tenen la condició, sense foscor ni Lluna', async () => {
    const res = await request(appAmb())
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hores: '47', objectiu: 'posta_sol' });
    expect(res.status).toBe(200);
    const hores: IndexHora[] = [res.body.index, ...res.body.properesHores];
    const actives = hores.filter((h) => h.factors.sol > 0);
    // Una o dues hores per vespre, mai la nit sencera.
    expect(actives.length).toBeGreaterThanOrEqual(1);
    expect(actives.length).toBeLessThanOrEqual(6);
    for (const h of hores) {
      expect(h.factors).not.toHaveProperty('foscor');
      expect(h.factors).not.toHaveProperty('lluna');
    }
    // Amb el cel ras i l'horitzó pla, la posta val 100.
    expect(Math.max(...actives.map((h) => h.valor))).toBe(100);
  });

  it('deDia és el Sol del cel estrellat, sigui quin sigui el fenomen', async () => {
    const app = appAmb();
    const cel = await request(app).get('/api/v1/visibilitat').query(LLOC);
    const posta = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, objectiu: 'posta_sol' });
    expect(posta.body.deDia).toBe(cel.body.deDia);
  });

  it('la pluja d’estels i l’eclipsi llegeixen el calendari; sense, 503', async () => {
    const sense = await request(appAmb())
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, objectiu: 'pluja_estels' });
    expect(sense.status).toBe(503);
    expect(sense.body.error.code).toBe('database_unavailable');

    const esdevenimentsActius = jest.fn(async () => ({ pluges: [], eclipsis: [] }));
    const amb = await request(appAmb({ esdevenimentsActius }))
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, objectiu: 'eclipsi' });
    expect(amb.status).toBe(200);
    expect(esdevenimentsActius).toHaveBeenCalledTimes(1);
    // Sense cap eclipsi al calendari, no hi ha res a veure.
    expect(amb.body.index.valor).toBe(0);
  });

  it('si el calendari falla, 503 sense donar un 0 que digui «no n’hi ha cap»', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const esdevenimentsActius = jest.fn(async () => {
      throw new Error('connexió perduda');
    });
    const res = await request(appAmb({ esdevenimentsActius }))
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, objectiu: 'pluja_estels' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it('la posta no llegeix el calendari, i un objectiu desconegut és un 400', async () => {
    const esdevenimentsActius = jest.fn(async () => ({ pluges: [], eclipsis: [] }));
    const app = appAmb({ esdevenimentsActius });
    await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, objectiu: 'sortida_sol' });
    expect(esdevenimentsActius).not.toHaveBeenCalled();
    const res = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, objectiu: 'lluna' });
    expect(res.status).toBe(400);
  });
});
