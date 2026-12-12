import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getFotosPendents,
  getPuntsPendents,
  moderaFoto,
  moderaPunt,
  ModeracioApiError,
} from '../moderacioApi';

afterEach(() => vi.unstubAllGlobals());

describe('API de moderació', () => {
  it.each([
    ['punts', getPuntsPendents],
    ['fotos', getFotosPendents],
  ] as const)('consulta la cua de %s amb autenticació i sense memòria cau', async (tipus, get) => {
    const fetchMock = vi.fn(async () => Response.json([{ id: '1' }]));
    vi.stubGlobal('fetch', fetchMock);
    const signal = new AbortController().signal;
    expect(await get('token', signal)).toEqual([{ id: '1' }]);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`/api/v1/admin/moderacio/${tipus}`);
    expect(new Headers(options.headers).get('Authorization')).toBe('Bearer token');
    expect(options.cache).toBe('no-store');
    expect(options.signal).toBe(signal);
  });

  it('rebutja una cua amb un format inesperat', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({})),
    );
    await expect(getFotosPendents('token')).rejects.toThrow('llista de moderació');
  });

  it('envia la decisió de punt i retorna la resposta', async () => {
    const fetchMock = vi.fn(async () => Response.json({ id: 'punt', estat: 'PUBLICAT' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(moderaPunt('token', 'id/1', { estat: 'PUBLICAT' })).resolves.toEqual({
      id: 'punt',
      estat: 'PUBLICAT',
    });
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/admin/moderacio/punts/id%2F1');
    expect(options.method).toBe('PATCH');
    expect(new Headers(options.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(options.body))).toEqual({ estat: 'PUBLICAT' });
  });

  it('gestiona tant la foto aprovada amb JSON com el rebuig sense cos', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ id: 'foto', estat: 'APROVADA' }))
        .mockResolvedValueOnce(new Response(null, { status: 204 })),
    );
    await expect(moderaFoto('token', 'foto', { estat: 'APROVADA' })).resolves.toEqual({
      id: 'foto',
      estat: 'APROVADA',
    });
    await expect(moderaFoto('token', 'foto', { estat: 'REBUTJADA' })).resolves.toBeUndefined();
  });

  it('exposa l’estat i el codi dels errors de l’API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: { code: 'already_moderated' } }, { status: 409 })),
    );
    const error = await moderaFoto('token', 'foto', { estat: 'APROVADA' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModeracioApiError);
    expect(error).toMatchObject({ status: 409, code: 'already_moderated' });
  });
});
