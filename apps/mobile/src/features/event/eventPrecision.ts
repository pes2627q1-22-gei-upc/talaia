import type { Esdeveniment, EsdevenimentDetall } from '@talaia/shared';

/**
 * Les dades del calendari no porten la precisió: mentre arriba el detall, o si falla, es pren
 * la que tenen avui les dades de cada forma. El migdia UTC d'una pluja és el marcador del dia
 * del màxim (README de l'API); qualsevol altra hora és publicada.
 */
export function provisionalPrecision(
  event: Esdeveniment,
): EsdevenimentDetall['horari']['precisio'] {
  const days = Date.parse(event.fi) - Date.parse(event.inici) >= 23 * 3_600_000;
  const dayMarker = days && /T12:00:00(\.000)?Z$/.test(event.maxim ?? '');
  return {
    inici: days ? 'dia' : 'minut',
    fi: days ? 'dia' : 'minut',
    maxim: event.maxim ? (dayMarker ? 'dia' : 'minut') : null,
  };
}
