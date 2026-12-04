import type { IndexHora } from '@talaia/shared';
import request from 'supertest';

import { createApp } from '../app';
import type {
  IndexHoraPunt,
  RecomanacionsRepository,
} from '../recomanacions/recomanacionsRepository';
import { createRecomanacionsService } from '../recomanacions/recomanacionsService';

// Una nit llunyana de desembre (la franja no passa mai): Orió és alt cap a mitjanit.
const QUERY = {
  lat: '41.3874',
  lon: '2.1686',
  data: '2099-12-15',
  desDe: '18',
  finsA: '6',
  tempsMaxim: '150',
};

/** Una fila de l'objectiu `constellacions` (ADR-0041), amb els factors que desa el worker. */
const fila = (puntId: string, hora: string, valor: number): IndexHoraPunt => ({
  puntId,
  hora,
  valor,
  franja: valor >= 70 ? 'ras' : valor >= 40 ? 'jus' : 'tap',
  factors: {
    nuvols: 1,
    condicio: 1,
    qualitat: 0.85,
    humitat: 1,
    sol: 1,
    foscor: 0.9,
    lluna: 0.8,
  } as unknown as IndexHora['factors'],
  foscorEstimada: false,
});

function setup(files: IndexHoraPunt[]) {
  const indexHores = jest.fn<
    ReturnType<RecomanacionsRepository['indexHores']>,
    Parameters<RecomanacionsRepository['indexHores']>
  >(async () => files);
  const repository: RecomanacionsRepository = {
    puntsDinsRadi: async () => [
      { id: 'a', nom: 'Montsec', municipi: 'Àger', lat: 42.02, lon: 0.73, distanciaM: 150_000 },
      { id: 'b', nom: 'Montseny', municipi: 'Fogars', lat: 41.77, lon: 2.44, distanciaM: 45_000 },
    ],
    indexHores,
  };
  const app = createApp({ recomanacions: createRecomanacionsService(repository) });
  return { app, indexHores };
}

describe('GET /api/v1/recomanacions?constellacio= (HU34, TG-212)', () => {
  it("llegeix l'índex de les constel·lacions i el multiplica per l'alçada d'Orió", async () => {
    const { app, indexHores } = setup([
      // 23:00 UTC: Orió és a uns 50° al sud-est, factor 1.
      fila('a', '2099-12-15T23:00:00.000Z', 80),
      // 18:00 UTC: Orió tot just surt per l'est, factor 0.
      fila('b', '2099-12-15T18:00:00.000Z', 95),
    ]);

    const res = await request(app)
      .get('/api/v1/recomanacions')
      .query({ ...QUERY, constellacio: 'Ori' });

    expect(res.status).toBe(200);
    expect(indexHores.mock.calls[0]?.[3]).toBe('constellacions');
    expect(res.body.constellacio).toEqual({ codi: 'Ori', nomLlati: 'Orion' });
    expect(res.body.avis).toBeUndefined();
    const [primer, segon] = res.body.punts;
    expect(primer).toMatchObject({ id: 'a', millorHora: { valor: 80, franja: 'ras' } });
    expect(primer.millorHora.factors).toEqual({
      nuvols: 1,
      sol: 1,
      foscor: 0.9,
      lluna: 0.8,
      humitat: 1,
      alcada: 1,
    });
    expect(segon).toMatchObject({
      id: 'b',
      millorHora: { valor: 0, franja: 'tap', factors: { alcada: 0 } },
    });
  });

  it('una constel·lació que no surt prou a Catalunya avisa amb constellacio_no_visible', async () => {
    const { app } = setup([fila('a', '2099-12-15T23:00:00.000Z', 80)]);

    const res = await request(app)
      .get('/api/v1/recomanacions')
      .query({ ...QUERY, constellacio: 'Cru' });

    expect(res.status).toBe(200);
    expect(res.body.avis).toBe('constellacio_no_visible');
    expect(res.body.punts[0].millorHora).toMatchObject({ valor: 0, factors: { alcada: 0 } });
  });

  it('el Sagitari al desembre només és amunt de dia: avisa amb constellacio_no_visible', async () => {
    // 14:00 UTC del 15/12: el Sagitari és a uns 20° (factor d'alçada > 0), però és de dia (Sol 0).
    const deDia: IndexHoraPunt = {
      ...fila('a', '2099-12-15T14:00:00.000Z', 0),
      factors: {
        nuvols: 1,
        condicio: 0,
        qualitat: 0.85,
        humitat: 1,
        sol: 0,
        foscor: 0.9,
        lluna: 1,
      } as unknown as IndexHora['factors'],
    };
    const { app } = setup([deDia]);

    const res = await request(app)
      .get('/api/v1/recomanacions')
      .query({ ...QUERY, desDe: '12', finsA: '18', constellacio: 'Sgr' });

    expect(res.status).toBe(200);
    expect(res.body.punts[0].millorHora.factors.alcada).toBeGreaterThan(0);
    expect(res.body.punts[0].millorHora.valor).toBe(0);
    expect(res.body.avis).toBe('constellacio_no_visible');
  });

  it('sense cap hora amb índex avisa amb sense_previsio', async () => {
    const { app } = setup([]);
    const res = await request(app)
      .get('/api/v1/recomanacions')
      .query({ ...QUERY, constellacio: 'Ori' });
    expect(res.body.avis).toBe('sense_previsio');
  });

  it('sense constellacio continua llegint el cel estrellat', async () => {
    const { app, indexHores } = setup([]);
    await request(app).get('/api/v1/recomanacions').query(QUERY);
    expect(indexHores.mock.calls[0]?.[3]).toBe('cel_estrellat');
  });

  it('un codi que no és de cap constel·lació és un 404 constellation_not_found', async () => {
    const { app } = setup([]);
    const res = await request(app)
      .get('/api/v1/recomanacions')
      .query({ ...QUERY, constellacio: 'Xyz' });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('constellation_not_found');
  });

  it.each([
    [{ constellacio: 'Orion' }, 'constellacio ha de ser el codi'],
    [{ constellacio: 'Ori', objectiu: 'via_lactia' }, "només va amb l'objectiu constellacions"],
    [
      {
        constellacio: 'Ori',
        esdevenimentId: 'geminides-2099',
        data: undefined,
        desDe: undefined,
        finsA: undefined,
      },
      'constellacio no va amb esdevenimentId',
    ],
  ])('respon 400 amb %j', async (canvis, missatge) => {
    const { app } = setup([]);
    const query = Object.fromEntries(
      Object.entries({ ...QUERY, ...canvis }).filter(([, v]) => v !== undefined),
    );
    const res = await request(app).get('/api/v1/recomanacions').query(query);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(res.body.error.message).toContain(missatge);
  });

  it('accepta constellacio amb objectiu=constellacions', async () => {
    const { app } = setup([]);
    const res = await request(app)
      .get('/api/v1/recomanacions')
      .query({ ...QUERY, constellacio: 'Ori', objectiu: 'constellacions' });
    expect(res.status).toBe(200);
  });
});
