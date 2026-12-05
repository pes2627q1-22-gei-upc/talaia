import type { PrecisioTemporal } from '@talaia/shared';

import { localDate, nightWindow } from '../index/night';

/** Límit amb precisió de dia d'una pluja importada de l'IMO, codificat en UTC. */
export type ObservationEvent = {
  inici: Date;
  fi: Date;
  precisio: { inici: PrecisioTemporal; fi: PrecisioTemporal };
  /** Només per als períodes IMO amb dies codificats en UTC (ADR-0026). */
  diesImoUtc: boolean;
};

/** Valida la precisió desada abans d'aplicar la mateixa regla a llista i registre. */
export function observationEventFromRow(row: {
  codi: string;
  inici: Date;
  fi: Date;
  precisio: unknown;
  diesImoUtc: boolean;
}): ObservationEvent {
  const precisio = row.precisio as { inici?: unknown; fi?: unknown } | null;
  const valid = (p: unknown): p is PrecisioTemporal =>
    p === 'dia' || p === 'hora' || p === 'minut' || p === 'segon';
  if (!valid(precisio?.inici) || !valid(precisio?.fi)) {
    throw new Error(`Precisió temporal invàlida per a ${row.codi}`);
  }
  return {
    inici: row.inici,
    fi: row.fi,
    precisio: { inici: precisio.inici, fi: precisio.fi },
    diesImoUtc: row.diesImoUtc,
  };
}

function calendarDay(date: Date, precision: PrecisioTemporal, imoUtc: boolean): string {
  return precision === 'dia' && imoUtc ? date.toISOString().slice(0, 10) : localDate(date);
}

/** Finestra [inici, fi): la nit anterior, els dies de l'esdeveniment i la matinada posterior. */
export function observationEventWindow(event: ObservationEvent): { from: Date; to: Date } {
  const firstDay = calendarDay(event.inici, event.precisio.inici, event.diesImoUtc);
  // El calendari consulta intervals semioberts: una fi exacta a mitjanit no ocupa el dia següent.
  // Amb precisió de dia, la data representa el dia mateix, no una hora exacta.
  const end = event.precisio.fi === 'dia' ? event.fi : new Date(event.fi.getTime() - 1);
  const lastDay = calendarDay(end, event.precisio.fi, event.diesImoUtc);
  const previousDay = new Date(Date.parse(`${firstDay}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  return { from: nightWindow(previousDay).from, to: nightWindow(lastDay).to };
}

export function observationMatchesEvent(event: ObservationEvent, observedAt: Date): boolean {
  const { from, to } = observationEventWindow(event);
  return observedAt >= from && observedAt < to;
}
