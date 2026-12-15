import type { PuntProposatNou } from '@talaia/shared';

import { ACCOUNT_BLOCKED } from '@/core/api/accountBlocked';
import { ApiError } from '@/core/api/httpClient';

/** Els mateixos màxims que l'API (`POST /punts`, TG-214), comptats sense els espais dels extrems. */
export const PROPOSAL_LIMITS = { nom: 100, municipi: 100, descripcio: 1000 } as const;

export type ProposalField = keyof typeof PROPOSAL_LIMITS;
export type ProposalDraft = Record<ProposalField, string>;
export type FieldError = 'required' | 'tooLong';

export const PROPOSAL_FIELDS = Object.keys(PROPOSAL_LIMITS) as ProposalField[];

type Param = string | string[] | undefined;

function parseNumber(value: Param): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

/**
 * Les coordenades de la ruta (`/proposa-punt?lat&lon`), tal com arriben: no s'arrodoneixen. Si són
 * dins de la caixa de Catalunya ho mira `isInCataloniaBox`; si són dins del contorn de l'ICGC, ho
 * diu l'API (422 `fora_de_catalunya`: Andorra, la Catalunya Nord…).
 */
export function parseCoords(lat: Param, lon: Param): { lat: number; lon: number } | null {
  const latitude = parseNumber(lat);
  const longitude = parseNumber(lon);
  if (latitude === null || longitude === null) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { lat: latitude, lon: longitude };
}

export function fieldError(field: ProposalField, value: string): FieldError | null {
  const text = value.trim();
  if (text === '') return 'required';
  if (text.length > PROPOSAL_LIMITS[field]) return 'tooLong';
  return null;
}

/** Els errors de cada camp i, si no n'hi ha cap, el cos de `POST /punts` sense espais als extrems. */
export function validateProposal(
  draft: ProposalDraft,
  coords: { lat: number; lon: number },
): { errors: Partial<Record<ProposalField, FieldError>>; proposal: PuntProposatNou | null } {
  const errors: Partial<Record<ProposalField, FieldError>> = {};
  for (const field of PROPOSAL_FIELDS) {
    const error = fieldError(field, draft[field]);
    if (error) errors[field] = error;
  }
  if (Object.keys(errors).length > 0) return { errors, proposal: null };
  return {
    errors,
    proposal: {
      nom: draft.nom.trim(),
      municipi: draft.municipi.trim(),
      descripcio: draft.descripcio.trim(),
      lat: coords.lat,
      lon: coords.lon,
    },
  };
}

export type ProposalErrorKey = 'outside' | 'alreadyExists' | 'limitReached' | 'invalid' | 'generic';

/**
 * Clau del missatge d'un enviament fallit (`proposePoint.errors.*`). `account_blocked` no en té:
 * l'app ja ensenya l'avís de compte bloquejat a tota la pantalla.
 *
 * `fieldsValid`: si el nom, el municipi i la descripció passen la validació del client, que és la
 * mateixa de l'API. Llavors un `validation_error` només pot ser pel lloc (la caixa de Catalunya de
 * l'API, que respon 400 i no 422), i «revisa els camps» deixaria l'usuari en un atzucac: es tracta
 * com `outside`, amb «Torna al mapa». L'app ja no ofereix aquests llocs, però per si de cas.
 */
export function proposalErrorKey(error: unknown, fieldsValid = false): ProposalErrorKey | null {
  if (!(error instanceof ApiError)) return 'generic';
  switch (error.code) {
    case ACCOUNT_BLOCKED:
      return null;
    case 'fora_de_catalunya':
      return 'outside';
    case 'proposal_already_exists':
      return 'alreadyExists';
    case 'proposal_limit_reached':
      return 'limitReached';
    case 'validation_error':
      return fieldsValid ? 'outside' : 'invalid';
    default:
      return 'generic';
  }
}

/**
 * Si un `proposal_already_exists` vol dir que la proposta ja es va desar. Passa quan l'enviament
 * anterior va acabar en `timeout` (`apiPost` talla als 15 s): l'API la pot haver desada igualment, i
 * el reintent, al mateix lloc, xoca amb ella mateixa. Llavors es tracta com enviada.
 */
export function alreadySentAfterTimeout(previous: unknown, error: unknown): boolean {
  return (
    previous instanceof ApiError &&
    previous.code === 'timeout' &&
    error instanceof ApiError &&
    error.code === 'proposal_already_exists'
  );
}
