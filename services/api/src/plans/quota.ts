import { ApiError } from '../middleware/errors';

export type QuotaOptions = {
  /** Intents per finestra. */
  max: number;
  finestraMs: number;
  /** El text del 429. */
  missatge: string;
  now?: () => number;
};

export type Quota = {
  /** Compta un intent de `clau`; si ja n'ha fet `max` a la finestra, 429 `too_many_requests`. */
  consumeix(clau: string): void;
};

/**
 * Quantes vegades pot fer una cosa cada perfil (ADR-0044: enviar missatges, provar codis): `max`
 * intents en una finestra fixa que comença amb el primer. El 429 porta `Retry-After` amb els segons
 * que falten perquè la finestra s'acabi, com `/visibilitat` i `/punts/{id}/rutes`.
 */
// ponytail: comptadors en memòria del procés. Valen mentre l'API sigui un sol procés (ADR-0044); amb
// més d'un, cadascun en portaria el seu compte, i un reinici els posa a zero. Llavors, una taula.
export function createQuota({ max, finestraMs, missatge, now = Date.now }: QuotaOptions): Quota {
  const finestres = new Map<string, { inici: number; intents: number }>();
  return {
    consumeix(clau) {
      const ara = now();
      // Només hi queden els perfils actius a l'última finestra.
      for (const [altra, { inici }] of finestres) {
        if (ara - inici >= finestraMs) finestres.delete(altra);
      }
      const finestra = finestres.get(clau) ?? { inici: ara, intents: 0 };
      if (finestra.intents >= max) {
        const segons = Math.max(1, Math.ceil((finestra.inici + finestraMs - ara) / 1000));
        throw new ApiError(429, 'too_many_requests', missatge, { 'Retry-After': String(segons) });
      }
      finestra.intents += 1;
      finestres.set(clau, finestra);
    },
  };
}
