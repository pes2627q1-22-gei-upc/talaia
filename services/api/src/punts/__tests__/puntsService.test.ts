import type { IndexHora } from '@talaia/shared';

import type { MapDocumentCache } from '../documentCache';
import type { IndexHoraPunt, PuntResum, PuntsRepository } from '../puntsRepository';
import { createPuntsService, eixHores, iniciHora, splitIndexHores } from '../puntsService';

const fila = (hora: string): IndexHora => ({
  hora,
  valor: 50,
  franja: 'jus',
  factors: { nuvols: 1, sol: 1, foscor: 0.6, lluna: 0.5 },
  foscorEstimada: true,
});

describe('iniciHora', () => {
  it("arrodoneix cap avall a l'hora en punt, en UTC", () => {
    expect(iniciHora(new Date('2026-10-18T21:59:59.999Z')).toISOString()).toBe(
      '2026-10-18T21:00:00.000Z',
    );
    expect(iniciHora(new Date('2026-10-18T22:00:00.000Z')).toISOString()).toBe(
      '2026-10-18T22:00:00.000Z',
    );
  });
});

describe('splitIndexHores', () => {
  const horaActual = new Date('2026-10-18T21:00:00.000Z');

  it("separa l'hora en curs de les següents", () => {
    const files = [
      '2026-10-18T21:00:00.000Z',
      '2026-10-18T22:00:00.000Z',
      '2026-10-18T23:00:00.000Z',
    ].map(fila);
    expect(splitIndexHores(files, horaActual)).toEqual({
      actual: files[0],
      properesHores: [files[1], files[2]],
    });
  });

  it("sense l'hora en curs calculada, actual és null però les següents hi són", () => {
    const files = [fila('2026-10-18T22:00:00.000Z')];
    expect(splitIndexHores(files, horaActual)).toEqual({ actual: null, properesHores: files });
  });

  it('sense cap fila: actual null i cap hora següent', () => {
    expect(splitIndexHores([], horaActual)).toEqual({ actual: null, properesHores: [] });
  });
});

describe('eixHores', () => {
  it("dona l'hora en curs i les `hores` següents, en ISO", () => {
    expect(eixHores(new Date('2026-12-01T21:00:00.000Z'), 2)).toEqual([
      '2026-12-01T21:00:00.000Z',
      '2026-12-01T22:00:00.000Z',
      '2026-12-01T23:00:00.000Z',
    ]);
  });
});

describe('getComparacio', () => {
  const ARA = new Date('2026-12-01T21:42:10.000Z');
  const A = { id: 'a', nom: 'Montsec', municipi: 'Àger', lat: 42, lon: 0.7, sqm: 21.4 };
  const B = { id: 'b', nom: 'Cap de Creus', municipi: 'Cadaqués', lat: 42.3, lon: 3.3, sqm: null };
  const cache: MapDocumentCache = {
    get: () => Promise.reject(new Error('el mapa no hi té res a veure')),
    invalidate: () => {},
  };
  const serviceAmb = (
    punts: PuntResum[],
    files: IndexHoraPunt[],
    error?: Error,
  ): ReturnType<typeof createPuntsService> => {
    const repository: PuntsRepository = {
      listPublished: async () => [],
      indexVersion: async () => null,
      findPublished: async () => undefined,
      indexHores: async () => [],
      findPublishedMany: async (ids) => {
        if (error) throw error;
        return punts.filter((p) => ids.includes(p.id));
      },
      valoracioLloc: async () => null,
      indexHoresMany: async () => files,
    };
    return createPuntsService(cache, repository);
  };
  const filaDe = (puntId: string, hora: string): IndexHoraPunt => ({ puntId, index: fila(hora) });

  it("alinea l'índex de cada punt a l'eix comú, amb null on no n'hi ha, en l'ordre d'ids", async () => {
    const files = [
      filaDe('a', '2026-12-01T21:00:00.000Z'),
      filaDe('a', '2026-12-01T22:00:00.000Z'),
      filaDe('a', '2026-12-01T23:00:00.000Z'),
      filaDe('b', '2026-12-01T22:00:00.000Z'),
    ];

    const comparacio = await serviceAmb([A, B], files).getComparacio(['b', 'a'], 2, ARA);

    expect(comparacio.hores).toEqual([
      '2026-12-01T21:00:00.000Z',
      '2026-12-01T22:00:00.000Z',
      '2026-12-01T23:00:00.000Z',
    ]);
    expect(comparacio.punts).toEqual([
      { ...B, index: [null, files[3]?.index, null] },
      { ...A, index: files.slice(0, 3).map((f) => f.index) },
    ]);
  });

  it('ignora les files fora de l’eix', async () => {
    const files = [filaDe('a', '2026-12-02T03:00:00.000Z')];
    const comparacio = await serviceAmb([A, B], files).getComparacio(['a', 'b'], 1, ARA);
    expect(comparacio.punts[0]?.index).toEqual([null, null]);
  });

  it('si algun punt no és publicat, 404 punt_not_found amb tots els que falten', async () => {
    await expect(serviceAmb([A], []).getComparacio(['x', 'a', 'y'], 24, ARA)).rejects.toMatchObject(
      {
        status: 404,
        code: 'punt_not_found',
        message: expect.stringContaining('x, y'),
      },
    );
  });

  it('un error de la base de dades és un 503 database_unavailable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      serviceAmb([], [], new Error('timeout')).getComparacio(['a', 'b'], 24, ARA),
    ).rejects.toMatchObject({ status: 503, code: 'database_unavailable' });
    jest.restoreAllMocks();
  });
});
