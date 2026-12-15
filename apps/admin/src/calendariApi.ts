import type {
  EsdevenimentAdmin,
  EsdevenimentAdminCanvis,
  EsdevenimentAdminNou,
  OpcionsCalendariAdmin,
} from '@talaia/shared';

export class CalendariApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(`La petició ha fallat (${status})`);
    this.name = 'CalendariApiError';
  }
}

async function request<T>(
  path: string,
  token: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    cache: 'no-store',
    signal: options.signal,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const error = body && typeof body === 'object' && 'error' in body ? body.error : null;
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : undefined;
    throw new CalendariApiError(response.status, code);
  }
  return response.json() as Promise<T>;
}

const base = '/api/v1/admin/esdeveniments';
export async function getAdminEsdeveniments(
  token: string,
  signal?: AbortSignal,
): Promise<EsdevenimentAdmin[]> {
  const data = await request<unknown>(base, token, { signal });
  if (!Array.isArray(data)) throw new Error('La resposta no conté una llista d’esdeveniments');
  return data as EsdevenimentAdmin[];
}
export function getAdminCalendariOpcions(
  token: string,
  signal?: AbortSignal,
): Promise<OpcionsCalendariAdmin> {
  return request(`${base}/opcions`, token, { signal });
}
export function getAdminEsdeveniment(
  token: string,
  codi: string,
  signal?: AbortSignal,
): Promise<EsdevenimentAdmin> {
  return request(`${base}/${encodeURIComponent(codi)}`, token, { signal });
}
export function createAdminEsdeveniment(
  token: string,
  data: EsdevenimentAdminNou,
): Promise<EsdevenimentAdmin> {
  return request(base, token, { method: 'POST', body: data });
}
export function patchAdminEsdeveniment(
  token: string,
  codi: string,
  changes: EsdevenimentAdminCanvis,
): Promise<EsdevenimentAdmin> {
  return request(`${base}/${encodeURIComponent(codi)}`, token, { method: 'PATCH', body: changes });
}
