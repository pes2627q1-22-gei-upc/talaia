import { ambMemoria, distanciaMetres, MAX_FRANGES, TTL_MS } from '../recomanacionsMemoria';
import type { RecomanacionsRepository } from '../recomanacionsRepository';

const BARCELONA = { lat: 41.3874, lon: 2.1686 };
const VIC = { lat: 41.9301, lon: 2.2549 };
const DES_DE = new Date('2026-12-15T21:00:00Z');
const FINS_A = new Date('2026-12-16T05:00:00Z');

const punt = (id: string, lat: number, lon: number) => ({
  id,
  nom: id,
  municipi: 'm',
  lat,
  lon,
  distanciaM: -1,
});
const hora = (puntId: string, valor: number) => ({
  puntId,
  hora: DES_DE.toISOString(),
  valor,
  franja: 'ras' as const,
  factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1 },
  foscorEstimada: false,
});

function repositori() {
  return {
    puntsDinsRadi: jest.fn<
      ReturnType<RecomanacionsRepository['puntsDinsRadi']>,
      Parameters<RecomanacionsRepository['puntsDinsRadi']>
    >(async () => [punt('montsec', 42.02, 0.73), punt('montseny', 41.77, 2.44)]),
    indexHores: jest.fn<
      ReturnType<RecomanacionsRepository['indexHores']>,
      Parameters<RecomanacionsRepository['indexHores']>
    >(async () => [hora('montsec', 88), hora('montseny', 60)]),
  };
}

describe('distanciaMetres', () => {
  // Valors de la fórmula inversa de Vincenty sobre el WGS84, l'el·lipsoide de PostGIS.
  it.each([
    ['Montsec', { lat: 42.02, lon: 0.73 }, 138_829],
    ['cap de Creus', { lat: 42.3191, lon: 3.3155 }, 140_637],
    ['delta de l’Ebre', { lat: 40.6436, lon: 0.7433 }, 145_587],
  ])('de Barcelona a %s, a menys de 25 m del valor exacte', (_nom, desti, esperat) => {
    expect(Math.abs(distanciaMetres(BARCELONA, desti) - esperat)).toBeLessThan(25);
  });
});

describe('ambMemoria', () => {
  it('calcula el radi i la distància des de cada origen amb una sola lectura del catàleg', async () => {
    const repo = repositori();
    const memoria = ambMemoria(repo);

    const desDeBarcelona = await memoria.puntsDinsRadi(BARCELONA, 100_000);
    const desDeVic = await memoria.puntsDinsRadi(VIC, null);

    expect(desDeBarcelona.map((p) => p.id)).toEqual(['montseny']);
    expect(desDeVic.map((p) => p.id)).toEqual(['montseny', 'montsec']);
    expect(desDeVic[0]?.distanciaM).toBe(distanciaMetres(VIC, { lat: 41.77, lon: 2.44 }));
    expect(repo.puntsDinsRadi).toHaveBeenCalledTimes(1);
    expect(repo.puntsDinsRadi.mock.calls[0]?.[1]).toBeNull();
  });

  it('les peticions simultànies comparteixen la lectura i cadascuna rep els seus punts', async () => {
    const repo = repositori();
    const memoria = ambMemoria(repo);

    const [un, altre] = await Promise.all([
      memoria.indexHores(['montsec'], DES_DE, FINS_A),
      memoria.indexHores(['montseny', 'montsec'], DES_DE, FINS_A),
    ]);

    expect(un).toEqual([hora('montsec', 88)]);
    expect(altre).toEqual([hora('montseny', 60), hora('montsec', 88)]);
    expect(repo.indexHores).toHaveBeenCalledTimes(1);
    expect(repo.indexHores).toHaveBeenCalledWith(
      ['montsec', 'montseny'],
      DES_DE,
      FINS_A,
      'cel_estrellat',
    );
  });

  it('cada franja i cada objectiu té la seva lectura', async () => {
    const repo = repositori();
    const memoria = ambMemoria(repo);

    await memoria.indexHores(['montsec'], DES_DE, FINS_A);
    await memoria.indexHores(['montsec'], DES_DE, FINS_A, 'constellacions');
    await memoria.indexHores(['montsec'], DES_DE, new Date('2026-12-16T04:00:00Z'));

    expect(repo.indexHores).toHaveBeenCalledTimes(3);
  });

  it('sense punts no llegeix res', async () => {
    const repo = repositori();
    await expect(ambMemoria(repo).indexHores([], DES_DE, FINS_A)).resolves.toEqual([]);
    expect(repo.indexHores).not.toHaveBeenCalled();
  });

  it('torna a llegir quan caduca i quan es descarta', async () => {
    let ara = 0;
    const repo = repositori();
    const memoria = ambMemoria(repo, () => ara);

    await memoria.puntsDinsRadi(BARCELONA, null);
    ara = TTL_MS - 1;
    await memoria.puntsDinsRadi(BARCELONA, null);
    expect(repo.puntsDinsRadi).toHaveBeenCalledTimes(1);

    ara = TTL_MS;
    await memoria.puntsDinsRadi(BARCELONA, null);
    expect(repo.puntsDinsRadi).toHaveBeenCalledTimes(2);

    memoria.invalida();
    await memoria.puntsDinsRadi(BARCELONA, null);
    expect(repo.puntsDinsRadi).toHaveBeenCalledTimes(3);
  });

  it('una lectura que falla arriba a qui la demana i no es guarda', async () => {
    const repo = repositori();
    repo.puntsDinsRadi.mockRejectedValueOnce(new Error('caiguda'));
    const memoria = ambMemoria(repo);

    await expect(memoria.puntsDinsRadi(BARCELONA, null)).rejects.toThrow('caiguda');
    await expect(memoria.puntsDinsRadi(BARCELONA, null)).resolves.toHaveLength(2);
  });

  it('no guarda més de MAX_FRANGES franges: la més vella surt', async () => {
    const repo = repositori();
    const memoria = ambMemoria(repo);
    const franja = (i: number) =>
      memoria.indexHores(['montsec'], DES_DE, new Date(FINS_A.getTime() + i * 3_600_000));

    for (let i = 0; i <= MAX_FRANGES; i += 1) await franja(i);
    expect(repo.indexHores).toHaveBeenCalledTimes(MAX_FRANGES + 1);

    await franja(MAX_FRANGES);
    expect(repo.indexHores).toHaveBeenCalledTimes(MAX_FRANGES + 1);
    await franja(0);
    expect(repo.indexHores).toHaveBeenCalledTimes(MAX_FRANGES + 2);
  });
});
