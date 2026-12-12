import type { IndexHora } from '@talaia/shared';
import request from 'supertest';

import { createApp } from '../app';
import type { IndexHoraPunt, PuntResum, PuntsRepository } from '../punts/puntsRepository';
import { createDefaultPuntsService } from '../punts/puntsService';

const HORA_MS = 3_600_000;

const MONTSEC: PuntResum = {
  id: '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d',
  nom: 'Observatori del Montsec',
  municipi: 'Àger',
  lat: 42.0244,
  lon: 0.7364,
  sqm: 21.4,
  textos: { es: { nom: 'Observatorio del Montsec' } },
};
const CREUS: PuntResum = {
  id: '0b8e6f5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
  nom: 'Cap de Creus',
  municipi: 'Cadaqués',
  lat: 42.3189,
  lon: 3.3159,
  sqm: null,
};
const CARO: PuntResum = {
  id: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f',
  nom: 'Mont Caro',
  municipi: 'Roquetes',
  lat: 40.8035,
  lon: 0.3509,
  sqm: 20.9,
};
const BONAIGUA: PuntResum = {
  id: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d',
  nom: 'Port de la Bonaigua',
  municipi: 'Alt Àneu',
  lat: 42.6633,
  lon: 1.0028,
  sqm: 21.1,
};
/** Un id que no és de cap punt publicat (retirat, pendent o inexistent). */
const RETIRAT = '1f2e3d4c-5b6a-4978-8a6b-5c4d3e2f1a0b';

const indexA = (hora: Date, valor: number): IndexHora => ({
  hora: hora.toISOString(),
  valor,
  franja: valor >= 70 ? 'ras' : valor >= 40 ? 'jus' : 'tap',
  factors: { nuvols: 1, sol: 1, foscor: 0.6, lluna: 0.8 },
  foscorEstimada: false,
  versio: 2,
});

type FakeOptions = {
  /** Hores des de `desDe` que el worker NO ha calculat, per punt. */
  forats?: Record<string, number[]>;
  error?: Error;
};

/**
 * Repositori fals: el catàleg publicat són aquests quatre punts (com la consulta real, en un ordre
 * qualsevol) i el worker ha calculat 60 hores des de `desDe` per a cadascun, menys els `forats`.
 */
function fakeRepository({ forats = {}, error }: FakeOptions = {}) {
  const repository: PuntsRepository & {
    crides: { punts: string[][]; index: Array<[string[], Date, Date]> };
  } = {
    crides: { punts: [], index: [] },
    listPublished: async () => [],
    indexVersion: async () => null,
    findPublished: async () => undefined,
    indexHores: async () => [],
    async findPublishedMany(ids) {
      if (error) throw error;
      repository.crides.punts.push([...ids]);
      return [BONAIGUA, CARO, CREUS, MONTSEC].filter((p) => ids.includes(p.id));
    },
    valoracioLloc: async () => null,
    async indexHoresMany(ids, desDe, finsA) {
      if (error) throw error;
      repository.crides.index.push([[...ids], desDe, finsA]);
      return ids.flatMap((puntId, p): IndexHoraPunt[] =>
        Array.from({ length: 60 }, (_, k) => k)
          .filter((k) => !forats[puntId]?.includes(k))
          .map((k) => new Date(desDe.getTime() + k * HORA_MS))
          .filter((hora) => hora < finsA)
          .map((hora, k) => ({ puntId, index: indexA(hora, 90 - 10 * p - k) })),
      );
    },
  };
  return repository;
}

const appWith = (repository: PuntsRepository = fakeRepository()) =>
  createApp({ punts: createDefaultPuntsService(repository) });

const URL = '/api/v1/punts/comparacio';
const ids = (...punts: Array<PuntResum | string>) =>
  punts.map((p) => (typeof p === 'string' ? p : p.id)).join(',');

describe('GET /api/v1/punts/comparacio', () => {
  afterEach(() => jest.restoreAllMocks());

  it("respon 200 amb els punts en l'ordre demanat i l'índex de l'hora en curs i les 24 següents", async () => {
    const res = await request(appWith())
      .get(URL)
      .query({ ids: ids(CREUS, MONTSEC, CARO) });

    expect(res.status).toBe(200);
    expect(res.body.punts.map((p: PuntResum) => p.id)).toEqual([CREUS.id, MONTSEC.id, CARO.id]);
    expect(res.body.hores).toHaveLength(25);
    expect(res.body.punts[1]).toEqual({
      id: MONTSEC.id,
      nom: MONTSEC.nom,
      municipi: 'Àger',
      lat: 42.0244,
      lon: 0.7364,
      sqm: 21.4,
      index: expect.any(Array),
    });
    expect(res.body.punts[0].sqm).toBeNull();
    for (const punt of res.body.punts) expect(punt.index).toHaveLength(25);
    expect(res.body.punts[0].index[0]).toMatchObject({ valor: 90, franja: 'ras', versio: 2 });
  });

  it("l'eix comença a l'hora en curs i va d'hora en hora; cada índex és el de la seva hora", async () => {
    const res = await request(appWith())
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS) });

    const inici = Date.parse(res.body.hores[0]);
    expect(inici % HORA_MS).toBe(0);
    expect(inici).toBeLessThanOrEqual(Date.now());
    expect(Date.now() - inici).toBeLessThan(HORA_MS);
    expect(res.body.hores).toEqual(
      res.body.hores.map((_: string, k: number) => new Date(inici + k * HORA_MS).toISOString()),
    );
    for (const punt of res.body.punts) {
      expect(punt.index.map((i: IndexHora) => i.hora)).toEqual(res.body.hores);
    }
  });

  it('alinea les hores: on un punt no té índex hi ha null, i els altres no es mouen', async () => {
    const repository = fakeRepository({ forats: { [CREUS.id]: [0, 1, 5] } });
    const res = await request(appWith(repository))
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS), hores: 6 });

    expect(res.status).toBe(200);
    expect(res.body.hores).toHaveLength(7);
    const [montsec, creus] = res.body.punts;
    expect(montsec.index.every((i: IndexHora | null) => i !== null)).toBe(true);
    expect(creus.index.map((i: IndexHora | null) => i?.hora ?? null)).toEqual([
      null,
      null,
      res.body.hores[2],
      res.body.hores[3],
      res.body.hores[4],
      null,
      res.body.hores[6],
    ]);
  });

  it('un punt sense cap índex calculat surt amb totes les hores a null', async () => {
    const forats = { [CARO.id]: Array.from({ length: 60 }, (_, k) => k) };
    const res = await request(appWith(fakeRepository({ forats })))
      .get(URL)
      .query({ ids: ids(CARO, BONAIGUA), hores: 3 });

    expect(res.status).toBe(200);
    expect(res.body.punts[0].index).toEqual([null, null, null, null]);
    expect(res.body.punts[1].index.filter(Boolean)).toHaveLength(4);
  });

  it('fa una sola consulta de punts i una d’índex per a tots els punts, amb el rang just', async () => {
    const repository = fakeRepository();
    await request(appWith(repository))
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS, CARO, BONAIGUA), hores: 6 });

    expect(repository.crides.punts).toEqual([[MONTSEC.id, CREUS.id, CARO.id, BONAIGUA.id]]);
    expect(repository.crides.index).toHaveLength(1);
    const [[idsIndex, desDe, finsA]] = repository.crides.index as [[string[], Date, Date]];
    expect(idsIndex).toHaveLength(4);
    expect(finsA.getTime() - desDe.getTime()).toBe(7 * HORA_MS);
  });

  it.each([
    [1, 2],
    [48, 49],
  ])('?hores=%i → %i hores a l’eix', async (hores, esperades) => {
    const res = await request(appWith())
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS), hores });
    expect(res.status).toBe(200);
    expect(res.body.hores).toHaveLength(esperades);
  });

  it('tradueix el nom segons Accept-Language, sense textos a la resposta', async () => {
    const res = await request(appWith())
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS) })
      .set('Accept-Language', 'es-ES,es;q=0.9');

    expect(res.body.punts[0]).toMatchObject({ nom: 'Observatorio del Montsec', municipi: 'Àger' });
    expect(res.body.punts[0].textos).toBeUndefined();
    expect(res.body.punts[1].nom).toBe('Cap de Creus');
    expect(res.headers.vary).toContain('Accept-Language');
  });

  it('accepta ids en majúscules i amb espais, i també ?ids=a&ids=b', async () => {
    const majuscules = await request(appWith())
      .get(URL)
      .query({ ids: ` ${MONTSEC.id.toUpperCase()} , ${CREUS.id}` });
    expect(majuscules.status).toBe(200);
    expect(majuscules.body.punts[0].id).toBe(MONTSEC.id);

    const repetit = await request(appWith()).get(
      `${URL}?ids=${CREUS.id}&ids=${MONTSEC.id}&hores=2`,
    );
    expect(repetit.status).toBe(200);
    expect(repetit.body.punts.map((p: PuntResum) => p.id)).toEqual([CREUS.id, MONTSEC.id]);
  });

  it('porta Cache-Control fins a la propera hora', async () => {
    const res = await request(appWith())
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS) });
    const maxAge = Number(/max-age=(\d+)/.exec(res.headers['cache-control'] ?? '')?.[1]);
    expect(maxAge).toBeGreaterThan(0);
    expect(maxAge).toBeLessThanOrEqual(3600);
  });

  it('algun punt que no existeix o no és publicat → 404 punt_not_found amb el seu id', async () => {
    const res = await request(appWith())
      .get(URL)
      .query({ ids: ids(MONTSEC, RETIRAT) });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'punt_not_found', message: expect.any(String) } });
    expect(res.body.error.message).toContain(RETIRAT);
    expect(res.body.error.message).not.toContain(MONTSEC.id);
  });

  it.each([
    ['sense ids', {}],
    ['ids buit', { ids: '' }],
    ['un sol punt', { ids: ids(MONTSEC) }],
    ['cinc punts', { ids: ids(MONTSEC, CREUS, CARO, BONAIGUA, RETIRAT) }],
    ['un punt repetit', { ids: ids(MONTSEC, CREUS, MONTSEC) }],
    ['repetit amb majúscules', { ids: ids(MONTSEC, MONTSEC.id.toUpperCase()) }],
    ['un id que no és un UUID', { ids: `${MONTSEC.id},cap-de-creus` }],
    ['una coma de més', { ids: `${MONTSEC.id},${CREUS.id},` }],
    ['hores = 0', { ids: ids(MONTSEC, CREUS), hores: 0 }],
    ['hores > 48', { ids: ids(MONTSEC, CREUS), hores: 49 }],
    ['hores no enter', { ids: ids(MONTSEC, CREUS), hores: '2.5' }],
  ])('%s → 400 validation_error', async (_cas, query) => {
    const res = await request(appWith()).get(URL).query(query);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'validation_error', message: expect.any(String) } });
  });

  it("no confon «comparacio» amb l'id d'un punt: l'error parla d'ids", async () => {
    const res = await request(appWith()).get(URL);
    expect(res.body.error.message).toMatch(/^ids/);
  });

  it('sense base de dades → 503 database_unavailable', async () => {
    const res = await request(createApp())
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS) });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it('si la base de dades falla → 503 database_unavailable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(appWith(fakeRepository({ error: new Error('connexió tancada') })))
      .get(URL)
      .query({ ids: ids(MONTSEC, CREUS) });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('database_unavailable');
  });

  it("surt a l'OpenAPI amb l'esquema ComparacioPunts", async () => {
    const res = await request(createApp()).get('/api/v1/openapi.json');
    const ruta = res.body.paths['/punts/comparacio'];
    expect(Object.keys(ruta.get.responses)).toEqual(['200', '400', '404', '503']);
    expect(ruta.get.parameters.map((p: { name: string }) => p.name)).toEqual(
      expect.arrayContaining(['ids', 'hores']),
    );
    expect(res.body.components.schemas.ComparacioPunts.required).toEqual(['hores', 'punts']);
  });
});
