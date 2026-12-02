import type { PuntAdmin } from '@talaia/shared';

import type { ModeracioRepository } from '../moderacioRepository';
import { createModeracioService } from '../moderacioService';

const ID = '7d3f2c1a-5b4e-4f6a-9c8d-1e2f3a4b5c6d';

const PUNT: PuntAdmin = {
  id: ID,
  slug: 'mirador-de-la-mola-3f9a1c',
  nom: 'Mirador de la Mola',
  municipi: 'Matadepera',
  descripcio: "Esplanada amb l'horitzó obert al sud.",
  altitud: null,
  horitzoObert: null,
  accessibilitat: null,
  sqm: null,
  estat: 'PUBLICAT',
  origen: 'COMUNITAT',
  dataCreacio: '2026-11-29T10:00:00.000Z',
  dataActualitzacio: '2026-11-30T09:00:00.000Z',
  lat: 41.6422,
  lon: 2.0187,
};

function setup(overrides: Partial<ModeracioRepository> = {}) {
  const repository: jest.Mocked<ModeracioRepository> = {
    listPuntsPendents: jest.fn(async () => []),
    moderaPunt: jest.fn(async (_id, estat) => ({ ...PUNT, estat })),
    estatPunt: jest.fn(async () => undefined),
    ...overrides,
  } as jest.Mocked<ModeracioRepository>;
  const mapa = { invalidateMapDocument: jest.fn() };
  return { repository, mapa, service: createModeracioService(repository, { mapa }) };
}

describe('moderacioService.moderaPunt', () => {
  it('aprovar-lo descarta el document del mapa', async () => {
    const { service, mapa, repository } = setup();

    await expect(service.moderaPunt(ID, { estat: 'PUBLICAT' })).resolves.toEqual(PUNT);

    expect(repository.moderaPunt).toHaveBeenCalledWith(ID, 'PUBLICAT');
    expect(mapa.invalidateMapDocument).toHaveBeenCalledTimes(1);
    expect(repository.estatPunt).not.toHaveBeenCalled();
  });

  it('rebutjar-lo no descarta res', async () => {
    const { service, mapa } = setup();

    await expect(service.moderaPunt(ID, { estat: 'REBUTJAT' })).resolves.toMatchObject({
      estat: 'REBUTJAT',
    });
    expect(mapa.invalidateMapDocument).not.toHaveBeenCalled();
  });

  it('si l’update no canvia res i el punt no existeix, 404 punt_not_found', async () => {
    const { service, mapa } = setup({ moderaPunt: jest.fn(async () => undefined) });

    await expect(service.moderaPunt(ID, { estat: 'PUBLICAT' })).rejects.toMatchObject({
      status: 404,
      code: 'punt_not_found',
    });
    expect(mapa.invalidateMapDocument).not.toHaveBeenCalled();
  });

  it.each([
    ['ja publicat', { estat: 'PUBLICAT', origen: 'COMUNITAT' }],
    ['ja rebutjat', { estat: 'REBUTJAT', origen: 'COMUNITAT' }],
    ['oficial', { estat: 'PUBLICAT', origen: 'OFICIAL' }],
  ] as const)(
    'si l’update no canvia res i el punt és %s, 409 already_moderated',
    async (_, actual) => {
      const { service, mapa } = setup({
        moderaPunt: jest.fn(async () => undefined),
        estatPunt: jest.fn(async () => actual),
      });

      await expect(service.moderaPunt(ID, { estat: 'PUBLICAT' })).rejects.toMatchObject({
        status: 409,
        code: 'already_moderated',
      });
      expect(mapa.invalidateMapDocument).not.toHaveBeenCalled();
    },
  );

  it('un error de la base de dades és un 503 database_unavailable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { service } = setup({
      moderaPunt: jest.fn(async () => {
        throw new Error('connection refused');
      }),
    });

    await expect(service.moderaPunt(ID, { estat: 'PUBLICAT' })).rejects.toMatchObject({
      status: 503,
      code: 'database_unavailable',
    });
  });
});
