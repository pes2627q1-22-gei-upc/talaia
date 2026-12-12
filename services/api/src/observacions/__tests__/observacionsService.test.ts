import { defaultNight } from '@talaia/shared';

import type { ObservacionsRepository } from '../observacionsRepository';
import {
  STORAGE_REMOVE_TIMEOUT_MS,
  createObservacionsService,
  fotoPath,
} from '../observacionsService';
import { storageUnavailable, type StorageGateway } from '../storageGateway';

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const PUNT = '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const ARA = new Date('2026-11-29T12:00:00.000Z');

function setup() {
  const repository: jest.Mocked<ObservacionsRepository> = {
    create: jest.fn(async (_perfilId, r) => ({
      ok: true as const,
      trofeusNous: [{ familiaCodi: 'observador', nivell: 1 }],
      insigniesNoves: [],
      registre: {
        id: r.id,
        punt: r.puntId ? { id: r.puntId, nom: 'Montsec', municipi: 'Àger', publicat: true } : null,
        mirador: r.miradorId ? { id: r.miradorId, nom: 'Casa', esborrat: false } : null,
        esdevenimentId: r.esdevenimentId,
        dataHora: r.dataHora.toISOString(),
        nit: r.nit,
        valoracio: r.valoracio,
        notes: r.notes,
        fotos: r.fotos.map((f) => ({ ...f, pujada: false, dataCreacio: ARA.toISOString() })),
        dataCreacio: ARA.toISOString(),
        dataActualitzacio: ARA.toISOString(),
      },
    })),
    addFoto: jest.fn(),
    exists: jest.fn(async (_perfilId: string, _id: string) => true),
    findFoto: jest.fn(
      async (_perfilId: string, _registreId: string, _fotoId: string) => 'ok' as const,
    ),
    list: jest.fn(),
    findById: jest.fn(async (_perfilId: string, _id: string, _abansDe: Date) => undefined),
    update: jest.fn(),
    removeFoto: jest.fn(),
    remove: jest.fn(),
  };
  const storage: jest.Mocked<StorageGateway> = {
    signedUploadUrls: jest.fn(async (paths) => paths.map((path) => ({ path, token: 't' }))),
    signedUrls: jest.fn(async (_paths: string[]) => new Map<string, string | null>()),
    remove: jest.fn(),
  };
  let n = 0;
  const service = createObservacionsService(repository, storage, {
    now: () => ARA,
    newId: () => `id-${++n}`,
  });
  return { repository, storage, service };
}

describe('createObservacionsService.create', () => {
  it.each([
    // 22:00 locals del 28: la nit del 28.
    ['2026-11-28T21:00:00Z', '2026-11-28'],
    // 03:00 locals del 29: encara és la nit del 28.
    ['2026-11-29T02:00:00Z', '2026-11-28'],
    // 13:00 locals del 29: ja és la nit del 29.
    ['2026-11-29T12:00:00Z', '2026-11-29'],
  ])('la nit de %s és %s (defaultNight de @talaia/shared)', async (dataHora, nit) => {
    const { repository, service } = setup();
    await service.create(PERFIL, { puntId: PUNT, dataHora, valoracio: 3 });
    expect(repository.create.mock.calls[0]![1].nit).toBe(nit);
    expect(nit).toBe(defaultNight(new Date(dataHora)));
  });

  it('el camí de cada foto és <perfil>/<registre>/<foto>.<ext>, amb el perfil del JWT', async () => {
    const { repository, storage, service } = setup();
    const creat = await service.create(PERFIL, {
      puntId: PUNT,
      dataHora: '2026-11-28T21:00:00Z',
      valoracio: 5,
      fotos: [{ tipus: 'image/jpeg' }, { tipus: 'image/webp' }],
    });

    const [perfilId, registre] = repository.create.mock.calls[0]!;
    expect(perfilId).toBe(PERFIL);
    expect(registre.id).toBe('id-1');
    expect(registre.fotos).toEqual([
      { id: 'id-2', ordre: 0, path: `${PERFIL}/id-1/id-2.jpg` },
      { id: 'id-3', ordre: 1, path: `${PERFIL}/id-1/id-3.webp` },
    ]);
    expect(storage.signedUploadUrls).toHaveBeenCalledWith([
      `${PERFIL}/id-1/id-2.jpg`,
      `${PERFIL}/id-1/id-3.webp`,
    ]);
    expect(creat.pujades.map((p) => p.fotoId)).toEqual(['id-2', 'id-3']);
    expect(creat.trofeusNous).toEqual([{ familiaCodi: 'observador', nivell: 1 }]);
  });

  it.each([
    [undefined, null],
    [3, 3],
  ])('passa la valoració del lloc (%s → %s)', async (valoracioLloc, desada) => {
    const { repository, service } = setup();
    await service.create(PERFIL, {
      puntId: PUNT,
      dataHora: '2026-11-28T21:00:00Z',
      valoracio: 5,
      valoracioLloc,
    });
    expect(repository.create.mock.calls[0]![1]).toMatchObject({
      valoracio: 5,
      valoracioLloc: desada,
    });
  });

  it('no fa servir cap dada del cos per triar el perfil', async () => {
    const { repository, service } = setup();
    const cos = {
      puntId: PUNT,
      dataHora: '2026-11-28T21:00:00Z',
      valoracio: 4,
      perfilId: 'un-altre',
    };
    await service.create(PERFIL, cos);
    expect(repository.create.mock.calls[0]![0]).toBe(PERFIL);
    expect(JSON.stringify(repository.create.mock.calls[0]![1])).not.toContain('un-altre');
  });

  it('rebutja una dataHora a més d’1 h en el futur sense tocar la base de dades', async () => {
    const { repository, service } = setup();
    await expect(
      service.create(PERFIL, { puntId: PUNT, dataHora: '2026-11-29T13:00:01Z', valoracio: 4 }),
    ).rejects.toMatchObject({ status: 400, code: 'validation_error' });
    expect(repository.create).not.toHaveBeenCalled();
  });
});

describe('createObservacionsService.create: errors del repositori', () => {
  it.each([
    ['duplicate', 409, 'observation_already_exists', 'a aquesta hora'],
    ['limit', 409, 'observation_limit_reached', '500'],
    ['punt_not_found', 422, 'punt_not_found', PUNT],
    ['event_not_found', 422, 'event_not_found', 'geminides-2026'],
    ['event_outside_observation_window', 422, 'event_outside_observation_window', 'període'],
  ] as const)('%s → %i %s', async (reason, status, code, missatge) => {
    const { repository, service } = setup();
    repository.create.mockResolvedValueOnce({ ok: false, reason });
    const error = await service
      .create(PERFIL, {
        puntId: PUNT,
        dataHora: '2026-11-28T21:00:00Z',
        valoracio: 3,
        esdevenimentId: 'geminides-2026',
      })
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ status, code });
    expect((error as Error).message).toContain(missatge);
  });
});

describe('createObservacionsService.addFoto', () => {
  it('404 sense cridar Storage ni desar res si el registre no existeix o no és seu', async () => {
    const { repository, storage, service } = setup();
    repository.exists.mockResolvedValueOnce(false);
    await expect(service.addFoto(PERFIL, 'r1', { tipus: 'image/jpeg' })).rejects.toMatchObject({
      status: 404,
      code: 'observation_not_found',
    });
    expect(repository.exists).toHaveBeenCalledWith(PERFIL, 'r1');
    expect(storage.signedUploadUrls).not.toHaveBeenCalled();
    expect(repository.addFoto).not.toHaveBeenCalled();
  });

  it('si existeix, signa la pujada i després la desa', async () => {
    const { repository, storage, service } = setup();
    repository.addFoto.mockResolvedValueOnce({
      ok: true,
      foto: { id: 'id-1', ordre: 2, path: `${PERFIL}/r1/id-1.png` },
    });
    await expect(service.addFoto(PERFIL, 'r1', { tipus: 'image/png' })).resolves.toEqual({
      fotoId: 'id-1',
      ordre: 2,
      path: `${PERFIL}/r1/id-1.png`,
      token: 't',
    });
    expect(storage.signedUploadUrls).toHaveBeenCalledWith([`${PERFIL}/r1/id-1.png`]);
    expect(storage.signedUploadUrls.mock.invocationCallOrder[0]).toBeLessThan(
      repository.addFoto.mock.invocationCallOrder[0]!,
    );
  });

  it.each([
    ['not_found', 404, 'observation_not_found'],
    ['limit', 409, 'photo_limit_reached'],
  ] as const)('%s del repositori → %i %s', async (reason, status, code) => {
    const { repository, service } = setup();
    repository.addFoto.mockResolvedValueOnce({ ok: false, reason });
    await expect(service.addFoto(PERFIL, 'r1', { tipus: 'image/jpeg' })).rejects.toMatchObject({
      status,
      code,
    });
  });
});

describe('createObservacionsService.get', () => {
  it('demana esborrar les fotos pendents de fa més de 2 h', async () => {
    const { repository, service } = setup();
    await expect(service.get(PERFIL, 'r1')).rejects.toMatchObject({ status: 404 });
    expect(repository.findById).toHaveBeenCalledWith(
      PERFIL,
      'r1',
      new Date('2026-11-29T10:00:00.000Z'),
    );
  });
});

describe('lectures si Storage falla', () => {
  const desat = {
    id: 'r1',
    punt: { id: PUNT, nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: null,
    dataHora: '2026-11-28T21:00:00.000Z',
    nit: '2026-11-28',
    valoracio: 4,
    notes: 'Cel net',
    fotos: [
      { id: 'f1', ordre: 0, path: 'p/r1/f1.jpg', pujada: true, dataCreacio: ARA.toISOString() },
    ],
    dataCreacio: ARA.toISOString(),
    dataActualitzacio: ARA.toISOString(),
  };

  it('list i get retornen el text amb les URL a null i ho escriuen al log', async () => {
    const { repository, storage, service } = setup();
    repository.list.mockResolvedValue([desat]);
    repository.findById.mockResolvedValue(desat);
    storage.signedUrls.mockRejectedValue(new Error('Storage no respon'));
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(service.list(PERFIL)).resolves.toEqual([
      expect.objectContaining({ id: 'r1', notes: 'Cel net', miniatura: null, nombreFotos: 1 }),
    ]);
    await expect(service.get(PERFIL, 'r1')).resolves.toMatchObject({
      id: 'r1',
      fotos: [{ id: 'f1', url: null }],
    });
    expect(errorLog).toHaveBeenCalledTimes(2);
    errorLog.mockRestore();
  });
});

describe('fotoPath', () => {
  it.each([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/heic', 'heic'],
  ] as const)('%s → .%s', (tipus, ext) => {
    expect(fotoPath('p', 'r', 'f', tipus)).toBe(`p/r/f.${ext}`);
  });
});

describe('createObservacionsService.update (TG-204)', () => {
  const REGISTRE = {
    id: 'r-1',
    punt: { id: PUNT, nom: 'Montsec', municipi: 'Àger', publicat: true },
    mirador: null,
    esdevenimentId: null,
    dataHora: '2026-11-28T21:00:00.000Z',
    nit: '2026-11-28',
    valoracio: 2,
    notes: null,
    fotos: [
      { id: 'f', ordre: 0, path: 'p/f.jpg', pujada: true, dataCreacio: ARA.toISOString() },
      { id: 'g', ordre: 1, path: 'p/g.jpg', pujada: false, dataCreacio: ARA.toISOString() },
    ],
    dataCreacio: ARA.toISOString(),
    dataActualitzacio: ARA.toISOString(),
  };

  it('passa només els camps que canvien, amb la nit de la dataHora nova', async () => {
    const { repository, service } = setup();
    repository.update.mockResolvedValue({ ok: true, registre: REGISTRE });
    await service.update(PERFIL, 'r-1', { dataHora: '2026-11-29T02:00:00Z', notes: null });
    expect(repository.update).toHaveBeenCalledWith(
      PERFIL,
      'r-1',
      { dataHora: new Date('2026-11-29T02:00:00Z'), nit: '2026-11-28', notes: null },
      new Date(+ARA - 2 * 60 * 60 * 1000),
    );
  });

  it('retorna les fotos amb URL com el get (null si no s’ha pujat)', async () => {
    const { repository, storage, service } = setup();
    repository.update.mockResolvedValue({ ok: true, registre: REGISTRE });
    storage.signedUrls.mockResolvedValue(new Map([['p/f.jpg', 'https://signed/f']]));
    const res = await service.update(PERFIL, 'r-1', { valoracio: 5 });
    expect(storage.signedUrls).toHaveBeenCalledWith(['p/f.jpg']);
    expect(res.fotos.map((f) => f.url)).toEqual(['https://signed/f', null]);
  });

  it('una dataHora a més d’1 h en el futur és un 400 sense tocar el repositori', async () => {
    const { repository, service } = setup();
    await expect(
      service.update(PERFIL, 'r-1', { dataHora: '2026-11-29T13:00:01Z' }),
    ).rejects.toMatchObject({ status: 400, code: 'validation_error' });
    expect(repository.update).not.toHaveBeenCalled();
  });

  it.each([
    ['not_found', 404, 'observation_not_found'],
    ['duplicate', 409, 'observation_already_exists'],
  ] as const)('%s → %d %s', async (reason, status, code) => {
    const { repository, service } = setup();
    repository.update.mockResolvedValue({ ok: false, reason });
    await expect(service.update(PERFIL, 'r-1', { valoracio: 1 })).rejects.toMatchObject({
      status,
      code,
    });
  });

  it.each([
    ['event_not_found', 'event_not_found'],
    ['event_outside_observation_window', 'event_outside_observation_window'],
  ] as const)('%s → 422 %s', async (reason, code) => {
    const { repository, service } = setup();
    repository.update.mockResolvedValue({ ok: false, reason, esdevenimentId: 'geminides-2026' });
    await expect(
      service.update(PERFIL, 'r-1', { esdevenimentId: 'geminides-2026' }),
    ).rejects.toMatchObject({ status: 422, code });
  });

  it('un PATCH que només canvia la data diu quin és el fenomen desat que no es troba', async () => {
    const { repository, service } = setup();
    repository.update.mockResolvedValue({
      ok: false,
      reason: 'event_not_found',
      esdevenimentId: 'geminides-2026',
    });
    await expect(
      service.update(PERFIL, 'r-1', { dataHora: '2026-11-28T22:00:00Z' }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'event_not_found',
      message: 'No hi ha cap esdeveniment amb id geminides-2026',
    });
  });
});

describe('createObservacionsService.removeFoto (TG-204)', () => {
  it('passa al repositori l’esborrat del fitxer a Storage', async () => {
    const { repository, storage, service } = setup();
    repository.removeFoto.mockImplementation(async (_p, _r, _f, removeFile) => {
      await removeFile('p/f.jpg');
      return { ok: true };
    });
    await service.removeFoto(PERFIL, 'r-1', 'f');
    expect(repository.removeFoto).toHaveBeenCalledWith(PERFIL, 'r-1', 'f', expect.any(Function));
    expect(storage.remove).toHaveBeenCalledWith(['p/f.jpg']);
  });

  it.each([
    ['not_found', 'observation_not_found'],
    ['photo_not_found', 'photo_not_found'],
  ] as const)('%s → 404 %s', async (reason, code) => {
    const { repository, service } = setup();
    repository.removeFoto.mockResolvedValue({ ok: false, reason });
    await expect(service.removeFoto(PERFIL, 'r-1', 'f')).rejects.toMatchObject({
      status: 404,
      code,
    });
  });
});

describe('createObservacionsService.confirmFoto (TG-205)', () => {
  const camins = ['jpg', 'png', 'webp', 'heic'].map((ext) => `${PERFIL}/r-1/f.${ext}`);

  it('la foto existeix: no toca Storage', async () => {
    const { repository, storage, service } = setup();
    await expect(service.confirmFoto(PERFIL, 'r-1', 'f')).resolves.toBeUndefined();
    expect(repository.findFoto).toHaveBeenCalledWith(PERFIL, 'r-1', 'f');
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it.each([
    ['not_found', 'observation_not_found'],
    ['photo_not_found', 'photo_not_found'],
  ] as const)(
    '%s: esborra el fitxer pujat (tots els camins del perfil) i 404 %s',
    async (estat, code) => {
      const { repository, storage, service } = setup();
      repository.findFoto.mockResolvedValue(estat);
      await expect(service.confirmFoto(PERFIL, 'r-1', 'f')).rejects.toMatchObject({
        status: 404,
        code,
      });
      expect(storage.remove).toHaveBeenCalledWith(camins);
    },
  );

  it('si Storage falla, respon igualment 404 i l’error només va al log', async () => {
    const { repository, storage, service } = setup();
    repository.findFoto.mockResolvedValue('not_found');
    storage.remove.mockRejectedValue(storageUnavailable());
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(service.confirmFoto(PERFIL, 'r-1', 'f')).rejects.toMatchObject({
      status: 404,
      code: 'observation_not_found',
    });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('createObservacionsService.remove (HU24, TG-205)', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('primer esborra la fila (amb el commit) i després els fitxers de Storage', async () => {
    const { repository, storage, service } = setup();
    const ordre: string[] = [];
    repository.remove.mockImplementation(async () => {
      ordre.push('commit');
      return { ok: true, paths: ['p/r/a.jpg', 'p/r/b.png'] };
    });
    storage.remove.mockImplementation(async () => {
      ordre.push('storage');
    });
    await expect(service.remove(PERFIL, 'r-1')).resolves.toBeUndefined();
    expect(repository.remove).toHaveBeenCalledWith(PERFIL, 'r-1');
    expect(storage.remove).toHaveBeenCalledWith(['p/r/a.jpg', 'p/r/b.png']);
    expect(ordre).toEqual(['commit', 'storage']);
  });

  it('sense fotos, no crida Storage', async () => {
    const { repository, storage, service } = setup();
    repository.remove.mockResolvedValue({ ok: true, paths: [] });
    await expect(service.remove(PERFIL, 'r-1')).resolves.toBeUndefined();
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('not_found → 404 observation_not_found, sense tocar Storage', async () => {
    const { repository, storage, service } = setup();
    repository.remove.mockResolvedValue({ ok: false, reason: 'not_found' });
    await expect(service.remove(PERFIL, 'r-1')).rejects.toMatchObject({
      status: 404,
      code: 'observation_not_found',
    });
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('si la base de dades falla, l’error es propaga i no toca Storage', async () => {
    const { repository, storage, service } = setup();
    repository.remove.mockRejectedValue(new Error('db'));
    await expect(service.remove(PERFIL, 'r-1')).rejects.toThrow('db');
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('si Storage falla després del commit, respon igualment i deixa els camins orfes al log', async () => {
    const { repository, storage, service } = setup();
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    repository.remove.mockResolvedValue({ ok: true, paths: ['p/r/a.jpg', 'p/r/b.png'] });
    storage.remove.mockRejectedValue(storageUnavailable());
    await expect(service.remove(PERFIL, 'r-1')).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('p/r/a.jpg, p/r/b.png'),
      expect.objectContaining({ code: 'storage_unavailable' }),
    );
  });

  it(`si Storage no respon en ${STORAGE_REMOVE_TIMEOUT_MS} ms, deixa d'esperar-lo i ho apunta al log`, async () => {
    jest.useFakeTimers();
    const { repository, storage, service } = setup();
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    repository.remove.mockResolvedValue({ ok: true, paths: ['p/r/a.jpg'] });
    storage.remove.mockReturnValue(new Promise<void>(() => {}));
    let acabat = false;
    const esborrat = service.remove(PERFIL, 'r-1').then(() => {
      acabat = true;
    });
    await jest.advanceTimersByTimeAsync(STORAGE_REMOVE_TIMEOUT_MS - 1);
    expect(acabat).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await esborrat;
    expect(acabat).toBe(true);
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('p/r/a.jpg'),
      expect.objectContaining({ message: expect.stringContaining('no ha respost') }),
    );
    expect(jest.getTimerCount()).toBe(0);
  });

  it('si Storage acaba a temps, no queda cap temporitzador pendent', async () => {
    jest.useFakeTimers();
    const { repository, storage, service } = setup();
    repository.remove.mockResolvedValue({ ok: true, paths: ['p/r/a.jpg'] });
    storage.remove.mockResolvedValue();
    await service.remove(PERFIL, 'r-1');
    expect(jest.getTimerCount()).toBe(0);
  });
});
