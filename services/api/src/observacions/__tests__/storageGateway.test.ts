import { StorageClient } from '@supabase/storage-js';

import { createObservacionsService } from '../observacionsService';
import type { ObservacionsRepository } from '../observacionsRepository';
import {
  BUCKET_OBSERVACIONS,
  SIGNED_URL_SECONDS,
  createStorageGateway,
  createSupabaseStorageGateway,
  unavailableStorage,
} from '../storageGateway';

jest.mock('@supabase/storage-js', () => ({ StorageClient: jest.fn() }));

/** El client de Storage simulat: `from(bucket)` retorna sempre el mateix objecte de mètodes. */
function mockClient() {
  const bucket = {
    createSignedUploadUrl: jest.fn(),
    createSignedUrls: jest.fn(),
    remove: jest.fn(),
  };
  const from = jest.fn(() => bucket);
  jest.mocked(StorageClient).mockImplementation(() => ({ from }) as unknown as StorageClient);
  const gateway = createSupabaseStorageGateway({
    supabaseUrl: 'https://example.supabase.co/',
    serviceRoleKey: 'service-role-key-de-prova',
    bucket: BUCKET_OBSERVACIONS,
  });
  return { bucket, from, gateway };
}

let errorLog: jest.SpyInstance;
beforeEach(() => {
  jest.mocked(StorageClient).mockReset();
  errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => errorLog.mockRestore());

const storageUnavailable = { status: 503, code: 'storage_unavailable' };

describe('createSupabaseStorageGateway', () => {
  it('fa servir l’API de Storage del projecte amb la clau service_role', () => {
    mockClient();
    expect(StorageClient).toHaveBeenCalledWith('https://example.supabase.co/storage/v1', {
      apikey: 'service-role-key-de-prova',
      Authorization: 'Bearer service-role-key-de-prova',
    });
  });

  describe('signedUploadUrls', () => {
    it('signa cada camí al bucket observacions i en retorna el token, en el mateix ordre', async () => {
      const { bucket, from, gateway } = mockClient();
      bucket.createSignedUploadUrl.mockImplementation(async (path: string) => ({
        data: { path, token: `token-${path}`, signedUrl: `https://x/${path}` },
        error: null,
      }));

      await expect(gateway.signedUploadUrls(['p/r/a.jpg', 'p/r/b.png'])).resolves.toEqual([
        { path: 'p/r/a.jpg', token: 'token-p/r/a.jpg' },
        { path: 'p/r/b.png', token: 'token-p/r/b.png' },
      ]);
      expect(from).toHaveBeenCalledWith(BUCKET_OBSERVACIONS);
      expect(bucket.createSignedUploadUrl.mock.calls).toEqual([['p/r/a.jpg'], ['p/r/b.png']]);
    });

    it('sense camins no crida Storage', async () => {
      const { bucket, gateway } = mockClient();
      await expect(gateway.signedUploadUrls([])).resolves.toEqual([]);
      expect(bucket.createSignedUploadUrl).not.toHaveBeenCalled();
    });

    it('un error del client és un 503 storage_unavailable', async () => {
      const { bucket, gateway } = mockClient();
      bucket.createSignedUploadUrl.mockResolvedValue({ data: null, error: new Error('timeout') });
      await expect(gateway.signedUploadUrls(['p/r/a.jpg'])).rejects.toMatchObject(
        storageUnavailable,
      );
      expect(errorLog).toHaveBeenCalled();
    });
  });

  describe('signedUrls', () => {
    it('signa tots els camins en una sola crida, d’1 h, i deixa a null els que tenen error', async () => {
      const { bucket, from, gateway } = mockClient();
      bucket.createSignedUrls.mockResolvedValue({
        data: [
          { path: 'p/r/a.jpg', signedUrl: 'https://signed/a', error: null },
          { path: 'p/r/b.jpg', signedUrl: '', error: 'Object not found' },
          { path: 'p/r/c.jpg', signedUrl: 'https://signed/c', error: null },
        ],
        error: null,
      });

      const urls = await gateway.signedUrls(['p/r/a.jpg', 'p/r/b.jpg', 'p/r/c.jpg']);
      expect(from).toHaveBeenCalledWith(BUCKET_OBSERVACIONS);
      expect(bucket.createSignedUrls).toHaveBeenCalledTimes(1);
      expect(bucket.createSignedUrls).toHaveBeenCalledWith(
        ['p/r/a.jpg', 'p/r/b.jpg', 'p/r/c.jpg'],
        3600,
      );
      expect(SIGNED_URL_SECONDS).toBe(3600);
      expect([...urls]).toEqual([
        ['p/r/a.jpg', 'https://signed/a'],
        ['p/r/b.jpg', null],
        ['p/r/c.jpg', 'https://signed/c'],
      ]);
    });

    it('sense camins no crida Storage', async () => {
      const { bucket, gateway } = mockClient();
      expect((await gateway.signedUrls([])).size).toBe(0);
      expect(bucket.createSignedUrls).not.toHaveBeenCalled();
    });

    it('un error del client és un 503 storage_unavailable', async () => {
      const { bucket, gateway } = mockClient();
      bucket.createSignedUrls.mockResolvedValue({ data: null, error: new Error('timeout') });
      await expect(gateway.signedUrls(['p/r/a.jpg'])).rejects.toMatchObject(storageUnavailable);
    });
  });

  describe('remove', () => {
    it('esborra els camins del bucket observacions', async () => {
      const { bucket, from, gateway } = mockClient();
      bucket.remove.mockResolvedValue({ data: [], error: null });
      await gateway.remove(['p/r/a.jpg', 'p/r/b.jpg']);
      expect(from).toHaveBeenCalledWith(BUCKET_OBSERVACIONS);
      expect(bucket.remove).toHaveBeenCalledWith(['p/r/a.jpg', 'p/r/b.jpg']);
    });

    it('en lots de 1000, el màxim que accepta Supabase', async () => {
      const { bucket, gateway } = mockClient();
      bucket.remove.mockResolvedValue({ data: [], error: null });
      const paths = Array.from({ length: 2001 }, (_, i) => `p/r/${i}.jpg`);
      await gateway.remove(paths);
      expect(bucket.remove.mock.calls.map(([lot]) => lot.length)).toEqual([1000, 1000, 1]);
    });

    it('sense camins no crida Storage', async () => {
      const { bucket, gateway } = mockClient();
      await gateway.remove([]);
      expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('un error del client és un 503 storage_unavailable', async () => {
      const { bucket, gateway } = mockClient();
      bucket.remove.mockResolvedValue({ data: null, error: new Error('timeout') });
      await expect(gateway.remove(['p/r/a.jpg'])).rejects.toMatchObject(storageUnavailable);
    });
  });
});

describe('createStorageGateway', () => {
  it('amb SUPABASE_SERVICE_ROLE_KEY, crea el client de Supabase', () => {
    jest.mocked(StorageClient).mockImplementation(() => ({ from: jest.fn() }) as never);
    const warn = jest.fn();
    const gateway = createStorageGateway({
      supabaseUrl: 'https://example.supabase.co',
      serviceRoleKey: 'service-role-key-de-prova',
      bucket: BUCKET_OBSERVACIONS,
      warn,
    });
    expect(gateway).not.toBe(unavailableStorage);
    expect(StorageClient).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('sense SUPABASE_SERVICE_ROLE_KEY, no crea cap client, avisa i retorna unavailableStorage', () => {
    const warn = jest.fn();
    const gateway = createStorageGateway({
      supabaseUrl: 'https://example.supabase.co',
      serviceRoleKey: undefined,
      bucket: BUCKET_OBSERVACIONS,
      warn,
    });
    expect(gateway).toBe(unavailableStorage);
    expect(StorageClient).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('SUPABASE_SERVICE_ROLE_KEY'));
  });
});

describe('unavailableStorage', () => {
  it('respon 503 storage_unavailable a tot el que necessita Storage', async () => {
    await expect(unavailableStorage.signedUploadUrls(['p/r/a.jpg'])).rejects.toMatchObject(
      storageUnavailable,
    );
    await expect(unavailableStorage.signedUrls(['p/r/a.jpg'])).rejects.toMatchObject(
      storageUnavailable,
    );
    await expect(unavailableStorage.remove(['p/r/a.jpg'])).rejects.toMatchObject(
      storageUnavailable,
    );
  });

  it('sense camins no necessita Storage', async () => {
    await expect(unavailableStorage.signedUploadUrls([])).resolves.toEqual([]);
    expect((await unavailableStorage.signedUrls([])).size).toBe(0);
    await expect(unavailableStorage.remove([])).resolves.toBeUndefined();
  });

  it('un registre amb fotos respon 503 i no es desa', async () => {
    const repository = { create: jest.fn() } as unknown as jest.Mocked<ObservacionsRepository>;
    const service = createObservacionsService(repository, unavailableStorage);
    await expect(
      service.create('perfil', {
        puntId: 'punt',
        dataHora: new Date().toISOString(),
        valoracio: 4,
        fotos: [{ tipus: 'image/jpeg' }],
      }),
    ).rejects.toMatchObject(storageUnavailable);
    expect(repository.create).not.toHaveBeenCalled();
  });
});
