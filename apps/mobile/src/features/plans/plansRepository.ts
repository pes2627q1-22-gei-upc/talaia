import type {
  CalendariPla,
  CodiPla,
  EsdevenimentsResponse,
  MissatgePla,
  ParticipantPla,
  Pla,
  PlaAmbRol,
  PlaCanvis,
  PlaNou,
  QuanPlans,
  UnioPla,
} from '@talaia/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/core/api/httpClient';

import { eventWindow } from './planModel';

/** Clau de TanStack Query dels plans de l'usuari: crear-ne un la invalida («Els meus plans»). */
export const PLANS_KEY = ['plans'] as const;

/** Els plans de l'usuari autenticat (`/api/v1/plans`, TG-156): l'API treu l'usuari del JWT. */
export const plansRepository = {
  create(plan: PlaNou): Promise<Pla> {
    return apiPost<Pla>('/plans', plan);
  },
  /** HU15, TG-162. L'esdeveniment del calendari del mòbil l'esborra `planCalendarRepository`. */
  remove(id: string): Promise<void> {
    return apiDelete<void>(`/plans/${encodeURIComponent(id)}`);
  },
  linkCalendar(id: string, link: CalendariPla): Promise<void> {
    return apiPut<void>(`/plans/${encodeURIComponent(id)}/calendari`, link);
  },
  /** El pla per al creador i per als participants, amb el `rol` (HU50). */
  get(id: string, signal?: AbortSignal): Promise<PlaAmbRol> {
    return apiGet<PlaAmbRol>(`/plans/${encodeURIComponent(id)}`, undefined, { signal });
  },
  /** Només els camps que han canviat (`planChanges`); el calendari va per `linkCalendar` (TG-161). */
  update(id: string, changes: PlaCanvis): Promise<Pla> {
    return apiPatch<Pla>(`/plans/${encodeURIComponent(id)}`, changes);
  },
  /** Futurs (del més proper al més llunyà) o passats (del més recent al més antic), TG-160. */
  list(quan: QuanPlans, signal?: AbortSignal): Promise<PlaAmbRol[]> {
    return apiGet<PlaAmbRol[]>('/plans', { quan }, { signal });
  },
  /** El codi d'invitació (TG-303, ADR-0044): l'API el crea la primera vegada; només el creador. */
  shareCode(id: string): Promise<CodiPla> {
    return apiPost<CodiPla>(`/plans/${encodeURIComponent(id)}/codi`, {});
  },
  /** S'uneix al pla del codi; l'API l'accepta amb espais i en minúscules. */
  join(codi: string): Promise<UnioPla> {
    return apiPost<UnioPla>('/plans/unir-se', { codi });
  },
  /**
   * Els missatges del xat, del més antic al més nou (ADR-0044): sense res, els 200 darrers; amb
   * `des` (la `dataCreacio` de l'últim), els nous i els del marge; amb `abans` (l'`id` del primer),
   * els 200 anteriors.
   */
  messages(
    id: string,
    cursor: { des?: string; abans?: string },
    signal?: AbortSignal,
  ): Promise<MissatgePla[]> {
    return apiGet<MissatgePla[]>(`/plans/${encodeURIComponent(id)}/missatges`, cursor, { signal });
  },
  sendMessage(id: string, text: string): Promise<MissatgePla> {
    return apiPost<MissatgePla>(`/plans/${encodeURIComponent(id)}/missatges`, { text });
  },
  /** El creador primer i després qui s'hi ha unit. */
  participants(id: string, signal?: AbortSignal): Promise<ParticipantPla[]> {
    return apiGet<ParticipantPla[]>(`/plans/${encodeURIComponent(id)}/participants`, undefined, {
      signal,
    });
  },
};

/**
 * «Els meus plans»: una clau per a cada llista sota `PLANS_KEY`, de manera que crear un pla
 * (`invalidateQueries({ queryKey: PLANS_KEY })`) refresca les dues. Porta l'idioma perquè el nom
 * del punt arriba traduït. Els passats només es demanen quan l'usuari els obre (`enabled`).
 */
export function usePlansQuery(quan: QuanPlans, enabled = true) {
  const { i18n } = useTranslation();
  return useQuery({
    queryKey: [...PLANS_KEY, quan, i18n.resolvedLanguage ?? 'ca'] as const,
    queryFn: ({ signal }) => plansRepository.list(quan, signal),
    enabled,
    retry: false,
  });
}

/**
 * Un pla (`GET /plans/{id}`), per editar-lo (TG-161). Penja de `PLANS_KEY`: desar-lo el refresca
 * amb les llistes. Des d'«Els meus plans» el pla ja és a la memòria cau de la llista i surt sense
 * esperar (sense esquelet); igualment es torna a demanar.
 */
export function usePlanQuery(id: string) {
  const { i18n } = useTranslation();
  const client = useQueryClient();
  return useQuery<PlaAmbRol>({
    queryKey: [...PLANS_KEY, 'detail', id, i18n.resolvedLanguage ?? 'ca'] as const,
    queryFn: ({ signal }) => plansRepository.get(id, signal),
    placeholderData: (): PlaAmbRol | undefined =>
      client
        .getQueriesData<PlaAmbRol[]>({ queryKey: PLANS_KEY })
        .flatMap(([, data]) => (Array.isArray(data) ? data : []))
        .find((plan) => plan.id === id),
    retry: false,
  });
}

/** Fenòmens d'un interval de dies, per posar nom als plans d'una llista (`planEventsRange`). */
export function fetchEventsBetween(from: string, to: string, signal?: AbortSignal) {
  return apiGet<EsdevenimentsResponse>('/esdeveniments', { des_de: from, fins_a: to }, { signal });
}

export function useEventsBetweenQuery(range: { from: string; to: string } | null) {
  const { i18n } = useTranslation();
  return useQuery({
    queryKey: [
      'esdeveniments',
      'plans',
      i18n.resolvedLanguage ?? 'ca',
      range?.from,
      range?.to,
    ] as const,
    queryFn: ({ signal }) => fetchEventsBetween(range!.from, range!.to, signal),
    enabled: range !== null,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

/** Fenòmens del calendari al voltant del dia del pla (`eventWindow`), per triar-ne un. */
export function fetchPlanEvents(date: string, signal?: AbortSignal) {
  const { from, to } = eventWindow(date);
  return apiGet<EsdevenimentsResponse>('/esdeveniments', { des_de: from, fins_a: to }, { signal });
}

export function usePlanEventsQuery(date: string) {
  return useQuery({
    queryKey: ['esdeveniments', 'plan', date] as const,
    queryFn: ({ signal }) => fetchPlanEvents(date, signal),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

/** Qui hi va (`GET /plans/{id}/participants`, TG-303): el creador i els participants. */
export function usePlanParticipantsQuery(id: string, enabled = true) {
  return useQuery({
    queryKey: ['plan-participants', id] as const,
    queryFn: ({ signal }) => plansRepository.participants(id, signal),
    enabled,
    retry: false,
  });
}
