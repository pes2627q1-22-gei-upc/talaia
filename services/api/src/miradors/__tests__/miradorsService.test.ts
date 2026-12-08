import type { MiradorPersonal, MiradorPersonalNou } from '@talaia/shared';

import type { MiradorsRepository } from '../miradorsRepository';
import { createMiradorsService } from '../miradorsService';

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const ID = '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d';
const NOU: MiradorPersonalNou = { nom: 'Turó de casa', lat: 41.6422, lon: 2.0187 };
const MIRADOR: MiradorPersonal = {
  id: ID,
  ...NOU,
  dataCreacio: '2026-12-06T19:00:00.000Z',
  dataActualitzacio: '2026-12-06T19:00:00.000Z',
};

function repositori(overrides: Partial<MiradorsRepository> = {}) {
  return {
    list: jest.fn(async () => [MIRADOR]),
    create: jest.fn(async () => ({ ok: true, mirador: MIRADOR }) as const),
    rename: jest.fn(async () => ({ ok: true, mirador: MIRADOR }) as const),
    remove: jest.fn(async () => true),
    ...overrides,
  } satisfies MiradorsRepository;
}

const caiguda = async (): Promise<never> => {
  throw new Error('connection terminated');
};

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('miradorsService.list', () => {
  it('torna els miradors del perfil que rep (el del JWT)', async () => {
    const repo = repositori();
    await expect(createMiradorsService(repo).list(PERFIL)).resolves.toEqual([MIRADOR]);
    expect(repo.list).toHaveBeenCalledWith(PERFIL);
  });

  it('503 database_unavailable si la base de dades falla', async () => {
    const repo = repositori({ list: caiguda });
    await expect(createMiradorsService(repo).list(PERFIL)).rejects.toMatchObject({
      status: 503,
      code: 'database_unavailable',
    });
  });
});

describe('miradorsService.create', () => {
  it('desa el mirador amb el perfil que rep', async () => {
    const repo = repositori();
    await expect(createMiradorsService(repo).create(PERFIL, NOU)).resolves.toEqual(MIRADOR);
    expect(repo.create).toHaveBeenCalledWith(PERFIL, NOU);
  });

  it.each([
    ['Andorra', 42.5063, 1.5218],
    ['Perpinyà', 42.6986, 2.8956],
    ['el mar davant de Barcelona', 41.3, 2.5],
    ['Madrid', 40.4168, -3.7038],
    ['lat i lon intercanviades', NOU.lon, NOU.lat],
  ])('422 fora_de_catalunya: %s, sense tocar la base de dades', async (_lloc, lat, lon) => {
    const repo = repositori();
    await expect(
      createMiradorsService(repo).create(PERFIL, { ...NOU, lat, lon }),
    ).rejects.toMatchObject({ status: 422, code: 'fora_de_catalunya' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('accepta Llívia, l’enclavament', async () => {
    const repo = repositori();
    await createMiradorsService(repo).create(PERFIL, { ...NOU, lat: 42.4637, lon: 1.9806 });
    expect(repo.create).toHaveBeenCalled();
  });

  it.each([
    ['limit', 'viewpoint_limit_reached'],
    ['name_taken', 'viewpoint_name_taken'],
    ['nearby', 'viewpoint_already_exists'],
  ] as const)('%s → 409 %s', async (reason, code) => {
    const repo = repositori({ create: async () => ({ ok: false, reason }) });
    await expect(createMiradorsService(repo).create(PERFIL, NOU)).rejects.toMatchObject({
      status: 409,
      code,
    });
  });

  it('503 database_unavailable si la base de dades falla', async () => {
    const repo = repositori({ create: caiguda });
    await expect(createMiradorsService(repo).create(PERFIL, NOU)).rejects.toMatchObject({
      status: 503,
      code: 'database_unavailable',
    });
  });
});

describe('miradorsService.rename', () => {
  it('canvia el nom del mirador del perfil', async () => {
    const repo = repositori();
    await expect(
      createMiradorsService(repo).rename(PERFIL, ID, { nom: 'Nou nom' }),
    ).resolves.toEqual(MIRADOR);
    expect(repo.rename).toHaveBeenCalledWith(PERFIL, ID, 'Nou nom');
  });

  it.each([
    ['not_found', 404, 'viewpoint_not_found'],
    ['name_taken', 409, 'viewpoint_name_taken'],
  ] as const)('%s → %i %s', async (reason, status, code) => {
    const repo = repositori({ rename: async () => ({ ok: false, reason }) });
    await expect(
      createMiradorsService(repo).rename(PERFIL, ID, { nom: 'Nou nom' }),
    ).rejects.toMatchObject({ status, code });
  });

  it('503 database_unavailable si la base de dades falla', async () => {
    const repo = repositori({ rename: caiguda });
    await expect(
      createMiradorsService(repo).rename(PERFIL, ID, { nom: 'Nou nom' }),
    ).rejects.toMatchObject({ status: 503, code: 'database_unavailable' });
  });
});

describe('miradorsService.remove', () => {
  it('esborra el mirador del perfil', async () => {
    const repo = repositori();
    await expect(createMiradorsService(repo).remove(PERFIL, ID)).resolves.toBeUndefined();
    expect(repo.remove).toHaveBeenCalledWith(PERFIL, ID);
  });

  it('404 viewpoint_not_found si el perfil no en té cap amb aquest id', async () => {
    const repo = repositori({ remove: async () => false });
    await expect(createMiradorsService(repo).remove(PERFIL, ID)).rejects.toMatchObject({
      status: 404,
      code: 'viewpoint_not_found',
    });
  });

  it('503 database_unavailable si la base de dades falla', async () => {
    const repo = repositori({ remove: caiguda });
    await expect(createMiradorsService(repo).remove(PERFIL, ID)).rejects.toMatchObject({
      status: 503,
      code: 'database_unavailable',
    });
  });
});
