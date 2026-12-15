import type { MiradorPersonal, MiradorPersonalCanvis, MiradorPersonalNou } from '@talaia/shared';
import { useQuery, type QueryClient } from '@tanstack/react-query';

import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '@/core/api/httpClient';

/** Una sola clau: els miradors no depenen de l'idioma. La comparteix «Els meus miradors» (TG-312). */
export const viewpointsKey = ['viewpoints'] as const;

/**
 * Un 404 en reanomenar o esborrar un mirador vol dir que ja no hi és (esborrat des d'un altre
 * dispositiu): no és un error per a l'usuari, però la llista que es té és antiga.
 */
async function alreadyGone<T>(client: QueryClient, request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      await client.invalidateQueries({ queryKey: viewpointsKey });
      return null;
    }
    throw error;
  }
}

/** Els miradors personals de l'usuari de la sessió (HU51, `/perfil/miradors`, TG-309). */
export const viewpointsRepository = {
  list(signal?: AbortSignal): Promise<MiradorPersonal[]> {
    return apiGet<MiradorPersonal[]>('/perfil/miradors', undefined, { signal });
  },
  create(mirador: MiradorPersonalNou): Promise<MiradorPersonal> {
    return apiPost<MiradorPersonal>('/perfil/miradors', mirador);
  },
  /** `null`: ja estava esborrat (404), i la llista es torna a demanar. */
  rename(client: QueryClient, id: string, canvis: MiradorPersonalCanvis) {
    return alreadyGone(
      client,
      apiPatch<MiradorPersonal>(`/perfil/miradors/${encodeURIComponent(id)}`, canvis),
    );
  },
  /** Un 404 també compta com a esborrat. */
  async remove(client: QueryClient, id: string): Promise<void> {
    await alreadyGone(client, apiDelete(`/perfil/miradors/${encodeURIComponent(id)}`));
  },
};

/** Només amb sessió: sense, `/perfil/miradors` respon 401. */
export function useViewpointsQuery(enabled: boolean) {
  return useQuery({
    queryKey: viewpointsKey,
    queryFn: ({ signal }) => viewpointsRepository.list(signal),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
