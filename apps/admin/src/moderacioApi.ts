import type {
  DecisioModeracioFoto,
  DecisioModeracioPunt,
  FotoModerada,
  FotoPendent,
  PuntAdmin,
  PuntPendent,
} from '@talaia/shared';

export class ModeracioApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(`La petició ha fallat (${status})`);
    this.name = 'ModeracioApiError';
  }
}

const base = '/api/v1/admin/moderacio';

async function request(
  path: string,
  token: string,
  options: { method?: 'GET' | 'PATCH'; body?: unknown; signal?: AbortSignal } = {},
): Promise<Response> {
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
    throw new ModeracioApiError(response.status, code);
  }
  return response;
}

async function list<T>(path: string, token: string, signal?: AbortSignal): Promise<T[]> {
  const response = await request(path, token, { signal });
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error('La resposta no conté una llista de moderació');
  return data as T[];
}

export function getPuntsPendents(token: string, signal?: AbortSignal): Promise<PuntPendent[]> {
  return list(`${base}/punts`, token, signal);
}

export function getFotosPendents(token: string, signal?: AbortSignal): Promise<FotoPendent[]> {
  return list(`${base}/fotos`, token, signal);
}

export async function moderaPunt(
  token: string,
  id: string,
  decisio: DecisioModeracioPunt,
): Promise<PuntAdmin> {
  const response = await request(`${base}/punts/${encodeURIComponent(id)}`, token, {
    method: 'PATCH',
    body: decisio,
  });
  return response.json() as Promise<PuntAdmin>;
}

export async function moderaFoto(
  token: string,
  id: string,
  decisio: DecisioModeracioFoto,
): Promise<FotoModerada | undefined> {
  const response = await request(`${base}/fotos/${encodeURIComponent(id)}`, token, {
    method: 'PATCH',
    body: decisio,
  });
  if (response.status === 204) return undefined;
  return response.json() as Promise<FotoModerada>;
}
