/**
 * Les pluges d'estels i els eclipsis del calendari tal com els necessita l'índex per fenomen
 * (ADR-0041). La conversió de les files és la mateixa al worker (punts del catàleg) i a l'API (un
 * lloc qualsevol del mapa, TG-341).
 */
import type { EclipsiActiu, PlujaActiva } from './objectius';

export type EsdevenimentsIndex = { pluges: PlujaActiva[]; eclipsis: EclipsiActiu[] };

/** Els tipus de fenomen del calendari que fa servir l'índex. */
export const TIPUS_CALENDARI_INDEX = ['pluja_estels', 'eclipsi_solar', 'eclipsi_llunar'] as const;

export type FilaCalendari = {
  tipus: string;
  inici: Date | string;
  fi: Date | string;
  maxim: Date | string | null;
  zhr: unknown;
  radiantMaxim: unknown;
};

const iso = (valor: Date | string) => new Date(valor).toISOString();

/**
 * Un número d'un camp jsonb. El `CamelCasePlugin` de `createDb` també passa a camelCase les claus
 * dels objectes niats (`ascensio_recta_graus` arriba com a `ascensioRectaGraus`): s'accepten totes
 * dues formes.
 */
const numero = (objecte: unknown, clau: string): number | null => {
  if (typeof objecte !== 'object' || objecte === null) return null;
  const camps = objecte as Record<string, unknown>;
  const camel = clau.replace(/_([a-z])/g, (_, lletra: string) => lletra.toUpperCase());
  const brut = camps[camel] ?? camps[clau];
  if (brut === null || brut === undefined || brut === '') return null;
  const valor = Number(brut);
  return Number.isFinite(valor) ? valor : null;
};

/**
 * Converteix les files del calendari. Una pluja sense màxim, sense ZHR o sense radiant no es pot
 * puntuar (ADR-0041) i es deixa fora, com si no hi fos.
 */
export function aEsdevenimentsIndex(files: FilaCalendari[]): EsdevenimentsIndex {
  const pluges: PlujaActiva[] = [];
  const eclipsis: EclipsiActiu[] = [];
  for (const f of files) {
    if (f.tipus === 'pluja_estels') {
      const zhr = numero(f.zhr, 'valor');
      const ra = numero(f.radiantMaxim, 'ascensio_recta_graus');
      const dec = numero(f.radiantMaxim, 'declinacio_graus');
      if (f.maxim === null || zhr === null || ra === null || dec === null) continue;
      pluges.push({
        inici: iso(f.inici),
        fi: iso(f.fi),
        maxim: iso(f.maxim),
        zhr,
        radiant: { ra, dec },
      });
    } else if (f.tipus === 'eclipsi_solar' || f.tipus === 'eclipsi_llunar') {
      eclipsis.push({
        tipus: f.tipus === 'eclipsi_solar' ? 'solar' : 'lunar',
        inici: iso(f.inici),
        fi: iso(f.fi),
      });
    }
  }
  return { pluges, eclipsis };
}
