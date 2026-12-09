import type { EstatFotoPunt, PuntAdmin } from '@talaia/shared';

import { ApiError } from '../../middleware/errors';
import type { StorageGateway } from '../../observacions/storageGateway';
import type { FilaFotoPendent, ModeracioRepository } from '../moderacioRepository';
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
    listFotosPendents: jest.fn(async () => []),
    aprovaFoto: jest.fn(async () => undefined),
    rebutjaFoto: jest.fn(async () => false),
    estatFoto: jest.fn(async () => undefined),
    ...overrides,
  } as jest.Mocked<ModeracioRepository>;
  const mapa = { invalidateMapDocument: jest.fn() };
  const fotos: jest.Mocked<StorageGateway> = {
    signedUploadUrls: jest.fn(),
    signedUrls: jest.fn(
      async (paths) => new Map(paths.map((path) => [path, `https://signed.example/${path}`])),
    ),
    remove: jest.fn(async (_paths: string[]) => undefined),
  };
  return { repository, mapa, fotos, service: createModeracioService(repository, { mapa, fotos }) };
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

const FOTO_ID = '2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091';
const FILA_FOTO: FilaFotoPendent = {
  id: FOTO_ID,
  puntId: ID,
  puntNom: 'Mirador de la Mola',
  path: `${ID}/${FOTO_ID}.jpg`,
  creadorId: '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f',
  creadorNom: 'Maria',
  dataCreacio: new Date('2026-12-07T18:00:00.000Z'),
};

describe('moderacioService.listFotosPendents', () => {
  it('signa les URL de totes les fotos d’un cop', async () => {
    const { service, fotos } = setup({ listFotosPendents: jest.fn(async () => [FILA_FOTO]) });

    await expect(service.listFotosPendents()).resolves.toEqual([
      {
        id: FOTO_ID,
        puntId: ID,
        puntNom: 'Mirador de la Mola',
        url: `https://signed.example/${FILA_FOTO.path}`,
        creador: { id: FILA_FOTO.creadorId, nom: 'Maria' },
        dataCreacio: '2026-12-07T18:00:00.000Z',
      },
    ]);
    expect(fotos.signedUrls).toHaveBeenCalledWith([FILA_FOTO.path]);
  });

  it('si Storage no les pot signar, la cua surt igual amb url null', async () => {
    const { service, fotos } = setup({ listFotosPendents: jest.fn(async () => [FILA_FOTO]) });
    fotos.signedUrls.mockRejectedValue(new ApiError(503, 'storage_unavailable', 'Storage caigut'));

    await expect(service.listFotosPendents()).resolves.toEqual([
      expect.objectContaining({ id: FOTO_ID, url: null }),
    ]);
  });
});

describe('moderacioService.moderaFoto', () => {
  it('APROVADA: torna la foto i no toca Storage', async () => {
    const aprovada = {
      id: FOTO_ID,
      puntId: ID,
      estat: 'APROVADA' as const,
      dataCreacio: '2026-12-07T18:00:00.000Z',
    };
    const { service, fotos, mapa } = setup({ aprovaFoto: jest.fn(async () => aprovada) });

    await expect(service.moderaFoto(FOTO_ID, { estat: 'APROVADA' })).resolves.toEqual(aprovada);
    expect(fotos.remove).not.toHaveBeenCalled();
    expect(mapa.invalidateMapDocument).not.toHaveBeenCalled();
  });

  it('REBUTJADA: esborra el fitxer de la foto dins de l’esborrat de la fila', async () => {
    const { service, fotos, repository } = setup({
      rebutjaFoto: jest.fn(async (_id, removeFile) => {
        await removeFile(FILA_FOTO.path);
        return true;
      }),
    });

    await expect(service.moderaFoto(FOTO_ID, { estat: 'REBUTJADA' })).resolves.toBeUndefined();
    expect(repository.rebutjaFoto).toHaveBeenCalledWith(FOTO_ID, expect.any(Function));
    expect(fotos.remove).toHaveBeenCalledWith([FILA_FOTO.path]);
  });

  it('REBUTJADA amb Storage caigut: 503 storage_unavailable i la fila es queda', async () => {
    // Com la transacció: si `removeFile` llança, l'esborrat es desfà.
    const taula = new Map<string, EstatFotoPunt>([[FOTO_ID, 'PENDENT']]);
    const { service, fotos } = setup({
      rebutjaFoto: jest.fn(async (id, removeFile) => {
        const abans = taula.get(id);
        if (abans !== 'PENDENT') return false;
        taula.delete(id);
        try {
          await removeFile(FILA_FOTO.path);
        } catch (err) {
          taula.set(id, abans);
          throw err;
        }
        return true;
      }),
    });
    fotos.remove.mockRejectedValue(new ApiError(503, 'storage_unavailable', 'Storage caigut'));

    await expect(service.moderaFoto(FOTO_ID, { estat: 'REBUTJADA' })).rejects.toMatchObject({
      status: 503,
      code: 'storage_unavailable',
    });
    expect(taula.get(FOTO_ID)).toBe('PENDENT');
  });

  it.each(['APROVADA', 'REBUTJADA'] as const)(
    '%s sense cap fila moderada: 404 photo_not_found si no existeix',
    async (estat) => {
      const { service } = setup();
      await expect(service.moderaFoto(FOTO_ID, { estat })).rejects.toMatchObject({
        status: 404,
        code: 'photo_not_found',
      });
    },
  );

  it.each([
    ['APROVADA', 'APROVADA'],
    ['REBUTJADA', 'APROVADA'],
    ['APROVADA', 'REBUTJADA'],
  ] as const)('%s sobre una foto %s: 409 already_moderated', async (estat, actual) => {
    const { service, fotos } = setup({ estatFoto: jest.fn(async () => actual) });
    await expect(service.moderaFoto(FOTO_ID, { estat })).rejects.toMatchObject({
      status: 409,
      code: 'already_moderated',
    });
    expect(fotos.remove).not.toHaveBeenCalled();
  });

  it.each(['APROVADA', 'REBUTJADA'] as const)(
    '%s sobre una foto PENDENT que no es modera (sense fitxer): 409 photo_not_uploaded',
    async (estat) => {
      const { service, fotos } = setup({ estatFoto: jest.fn(async () => 'PENDENT' as const) });
      await expect(service.moderaFoto(FOTO_ID, { estat })).rejects.toMatchObject({
        status: 409,
        code: 'photo_not_uploaded',
      });
      expect(fotos.remove).not.toHaveBeenCalled();
    },
  );

  it('un error de la base de dades és un 503 database_unavailable', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { service } = setup({
      aprovaFoto: jest.fn(async () => {
        throw new Error('connection refused');
      }),
    });
    await expect(service.moderaFoto(FOTO_ID, { estat: 'APROVADA' })).rejects.toMatchObject({
      status: 503,
      code: 'database_unavailable',
    });
  });
});
