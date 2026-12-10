import type { MissatgePla } from '@talaia/shared';

import { ApiError } from '@/core/api/httpClient';

/** Cada quant es demanen els missatges nous mentre el xat es veu (ADR-0044). */
export const CHAT_POLL_MS = 5_000;

/** Els que torna l'API com a molt en una resposta (`MAX_MISSATGES`): si n'arriben tants, n'hi ha més. */
export const CHAT_PAGE = 200;

/** Màxim de caràcters d'un missatge (`MissatgePlaNou`). */
export const MESSAGE_MAX = 1000;

const order = (a: MissatgePla, b: MissatgePla) =>
  a.dataCreacio === b.dataCreacio
    ? a.id.localeCompare(b.id)
    : Date.parse(a.dataCreacio) - Date.parse(b.dataCreacio);

/**
 * Ajunta els missatges que ja hi ha amb els que arriben, sense repetir-ne cap pel seu `id` (la
 * consulta amb `?des=` torna també els del marge de 10 s), en l'ordre de l'API `(dataCreacio, id)`.
 */
export function mergeMessages(
  current: readonly MissatgePla[],
  incoming: readonly MissatgePla[],
): MissatgePla[] {
  if (incoming.length === 0) return current as MissatgePla[];
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort(order);
}

/**
 * El cursor de lectura després d'una consulta: la `dataCreacio` més recent del que ha arribat pel
 * sondeig. Un missatge propi acabat d'enviar no hi compta: si el cursor hi saltés, els missatges
 * dels altres d'abans (un sondeig que ha fallat, l'app en segon pla) no arribarien mai.
 */
export function readCursor(
  since: string | undefined,
  received: readonly MissatgePla[],
): string | undefined {
  return received.reduce<string | undefined>(
    (max, message) =>
      max === undefined || Date.parse(message.dataCreacio) > Date.parse(max)
        ? message.dataCreacio
        : max,
    since,
  );
}

/** El text de l'error en enviar un missatge. */
export function sendErrorKey(error: unknown) {
  if (!(error instanceof ApiError)) return 'plans.chat.sendError' as const;
  if (error.status === 429) return 'plans.chat.tooMany' as const;
  if (error.status === 403) return 'plans.chat.blocked' as const;
  if (error.status === 404) return 'plans.chat.gone' as const;
  return 'plans.chat.sendError' as const;
}
