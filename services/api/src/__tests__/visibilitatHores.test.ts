import type { Coordenades, OpenMeteoClient } from '@talaia/index';
import type { PrevisioMeteoHora } from '@talaia/shared';
import request from 'supertest';

import { createApp } from '../app';
import {
  HORES_CONSULTABLES,
  createVisibilitatService,
  type VisibilitatDeps,
} from '../visibilitat/visibilitatService';

const HORA_MS = 3_600_000;
const horaEnPunt = (t: number) => new Date(Math.floor(t / HORA_MS) * HORA_MS).toISOString();
const horaActual = () => horaEnPunt(Date.now());
const desDeAra = (hores: number) => horaEnPunt(Date.now() + hores * HORA_MS);

/** 4 dies de previsió amb el cel ras des de les 00:00 UTC d'avui, com la d'Open-Meteo. */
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
  const app = createApp({
    visibilitat: createVisibilitatService({
      meteo,
      sqmProper: async (lloc) => ({ ...lloc, sqm: 21.56 }),
      ...opcions,
    }),
  });
  return { app, meteo };
}

const LLOC = { lat: '41.9522', lon: '1.5237' };

describe('GET /api/v1/visibilitat?hores= (HU52, TG-308)', () => {
  it("amb hores=3, l'índex de l'hora en curs i de les 3 següents, amb una sola crida", async () => {
    const { app, meteo } = appAmb();

    const res = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hores: '3' });

    expect(res.status).toBe(200);
    expect(res.body.index.hora).toBe(horaActual());
    expect(res.body.properesHores.map((h: { hora: string }) => h.hora)).toEqual([
      desDeAra(1),
      desDeAra(2),
      desDeAra(3),
    ]);
    for (const h of res.body.properesHores) {
      expect(Object.keys(h.factors).sort()).toEqual([
        'foscor',
        'humitat',
        'lluna',
        'nuvols',
        'sol',
      ]);
      expect(h.foscorEstimada).toBe(false);
    }
    expect(meteo.previsio).toHaveBeenCalledTimes(1);
  });

  it('sense hores, la resposta no porta properesHores (com fins ara)', async () => {
    const { app } = appAmb();
    const res = await request(app).get('/api/v1/visibilitat').query(LLOC);
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('properesHores');
  });

  it(`no passa de les ${HORES_CONSULTABLES} hores consultables`, async () => {
    const { app } = appAmb();
    const hora = desDeAra(48);

    const res = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hora, hores: '48' });

    expect(res.status).toBe(200);
    const hores = res.body.properesHores.map((h: { hora: string }) => h.hora);
    expect(hores).toHaveLength(HORES_CONSULTABLES - 48);
    expect(hores.at(-1)).toBe(desDeAra(HORES_CONSULTABLES));
  });

  it('compta com una sola consulta per al límit del client, també amb 48 hores', async () => {
    const { app, meteo } = appAmb({ maxPrevisionsPerClient: 1 });

    await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hores: '48' })
      .expect(200);
    // El mateix lloc, amb una altra franja: surt de la memòria cau.
    const mateix = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hora: desDeAra(5), hores: '12' });
    // Un lloc nou ja supera el límit d'1 consulta nova.
    const nou = await request(app)
      .get('/api/v1/visibilitat')
      .query({ lat: '41.5', lon: '2.0', hores: '1' });

    expect(mateix.status).toBe(200);
    expect(mateix.headers['x-cache']).toBe('HIT');
    expect(nou.status).toBe(429);
    expect(meteo.previsio).toHaveBeenCalledTimes(1);
  });

  it("amb l'SQM d'una cel·la veïna, totes les hores porten la foscor estimada", async () => {
    const { app } = appAmb({
      sqmProper: async (lloc) => ({ lat: lloc.lat + 0.02, lon: lloc.lon, sqm: 21.56 }),
    });

    const res = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hores: '2' });

    expect(res.body.index.foscorEstimada).toBe(true);
    expect(res.body.properesHores).toHaveLength(2);
    expect(res.body.properesHores.every((h: { foscorEstimada: boolean }) => h.foscorEstimada)).toBe(
      true,
    );
  });

  it.each(['0', '49', '1.5', 'moltes'])('respon 400 amb hores=%s', async (hores) => {
    const { app, meteo } = appAmb();

    const res = await request(app)
      .get('/api/v1/visibilitat')
      .query({ ...LLOC, hores });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(res.body.error.message).toContain('hores');
    expect(meteo.previsio).not.toHaveBeenCalled();
  });

  it("surt a l'OpenAPI: el paràmetre hores i properesHores a la resposta", async () => {
    const { app } = appAmb();
    const res = await request(app).get('/api/v1/openapi.json');
    const params = res.body.paths['/visibilitat'].get.parameters.map(
      (p: { name: string }) => p.name,
    );
    expect(params).toContain('hores');
    expect(res.body.components.schemas.VisibilitatUbicacio.properties).toHaveProperty(
      'properesHores',
    );
  });
});
