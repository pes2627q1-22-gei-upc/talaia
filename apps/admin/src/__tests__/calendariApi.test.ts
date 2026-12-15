import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CalendariApiError,
  getAdminCalendariOpcions,
  getAdminEsdeveniment,
  getAdminEsdeveniments,
  patchAdminEsdeveniment,
} from '../calendariApi';

afterEach(() => vi.unstubAllGlobals());

describe('client del calendari administratiu', () => {
  it('envia el token i permet cancel·lar la consulta de la llista', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const signal = new AbortController().signal;
    await expect(getAdminEsdeveniments('token', signal)).resolves.toEqual([]);
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/admin/esdeveniments');
    expect(options.signal).toBe(signal);
    expect(options.cache).toBe('no-store');
    expect(options.headers.get('Authorization')).toBe('Bearer token');
  });
  it('fa servir la ruta d’opcions i escapa el codi del detall', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async (_url: string) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await getAdminCalendariOpcions('token');
    await getAdminEsdeveniment('token', 'a/b');
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/v1/admin/esdeveniments/opcions');
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/v1/admin/esdeveniments/a%2Fb');
  });
  it('envia un PATCH parcial en JSON', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('{"publicat":false}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await patchAdminEsdeveniment('token', 'event', { publicat: false });
    const options = fetchMock.mock.calls[0]![1];
    expect(options.method).toBe('PATCH');
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({ publicat: false });
  });
  it('conserva l’estat i el codi dels errors de l’API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"error":{"code":"forbidden"}}', { status: 403 })),
    );
    await expect(getAdminEsdeveniments('token')).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
    } satisfies Partial<CalendariApiError>);
  });
  it('rebutja una llista amb un format inesperat', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    await expect(getAdminEsdeveniments('token')).rejects.toThrow('llista');
  });
});
