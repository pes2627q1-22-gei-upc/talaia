import type { PrecisioTemporal } from '@talaia/shared';

export type ConvencioDia = 'utc' | 'catala';
export type CampTemporal = 'inici' | 'fi' | 'maxim';
export type DataFormulari = { data: string; hora: string; precisio: PrecisioTemporal };

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function parts(date: Date) {
  const p = Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return { data: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}:${p.second}` };
}

function parseDate(data: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Data invàlida');
  const ms = Date.parse(`${data}T00:00:00Z`);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== data)
    throw new Error('Data invàlida');
  return ms;
}

/** Resol una hora civil amb la zona catalana, sense dependre de la zona del navegador. */
export function horaCatalanaAUTC(data: string, hora: string): string {
  const midnight = parseDate(data);
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(hora);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] ?? 0) > 59)
    throw new Error('Hora invàlida');
  const time = `${match[1]}:${match[2]}:${match[3] ?? '00'}`;
  const wall =
    midnight + (Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] ?? 0)) * 1000;
  // Recollim els offsets reals al voltant del dia, incloent-hi les dues bandes d'un canvi d'hora.
  const offsets = new Set<number>();
  for (const delta of [-86400000, 0, 86400000]) {
    const instant = wall + delta;
    const local = parts(new Date(instant));
    offsets.add(Date.parse(`${local.data}T${local.hora}Z`) - instant);
  }
  const candidates = [...offsets]
    .map((offset) => wall - offset)
    .filter((instant) => {
      const local = parts(new Date(instant));
      return local.data === data && local.hora === time;
    });
  if (candidates.length === 0)
    throw new Error('Aquesta hora no existeix a Catalunya pel canvi d’hora.');
  if (candidates.length > 1)
    throw new Error('Aquesta hora es repeteix a Catalunya pel canvi d’hora; tria una altra hora.');
  return new Date(candidates[0]!).toISOString();
}

/** Manté les convencions històriques: fonts importades en UTC i fases calculades en dia civil. */
export function diaAUTC(data: string, camp: CampTemporal, convencio: ConvencioDia): string {
  const midnight = parseDate(data);
  if (convencio === 'utc')
    return new Date(
      midnight + (camp === 'fi' ? 86399000 : camp === 'maxim' ? 43200000 : 0),
    ).toISOString();
  if (camp === 'maxim') return horaCatalanaAUTC(data, '12:00:00');
  if (camp === 'inici') return horaCatalanaAUTC(data, '00:00:00');
  const next = new Date(midnight + 86400000).toISOString().slice(0, 10);
  return new Date(Date.parse(horaCatalanaAUTC(next, '00:00:00')) - 1000).toISOString();
}

export function instantAFormulari(
  instant: string,
  precisio: PrecisioTemporal,
  convencio: ConvencioDia,
): DataFormulari {
  const date = new Date(instant);
  if (!Number.isFinite(date.getTime())) throw new Error('Instant invàlid');
  const local = parts(date);
  const data =
    precisio === 'dia' && convencio === 'utc' ? date.toISOString().slice(0, 10) : local.data;
  const hora =
    precisio === 'dia'
      ? ''
      : precisio === 'hora'
        ? local.hora.slice(0, 2)
        : precisio === 'minut'
          ? local.hora.slice(0, 5)
          : local.hora;
  return { data, hora, precisio };
}

/** Converteix un camp nou o editat; els camps intactes conserven l'instant original. */
export function formulariAInstant(
  valor: DataFormulari,
  camp: CampTemporal,
  convencio: ConvencioDia,
): string {
  if (valor.precisio === 'dia') return diaAUTC(valor.data, camp, convencio);
  const expected =
    valor.precisio === 'hora'
      ? /^\d{2}$/
      : valor.precisio === 'minut'
        ? /^\d{2}:\d{2}$/
        : /^\d{2}:\d{2}:\d{2}$/;
  if (!expected.test(valor.hora)) throw new Error('Hora incoherent amb la precisió indicada');
  return horaCatalanaAUTC(
    valor.data,
    valor.precisio === 'hora' ? `${valor.hora}:00:00` : valor.hora,
  );
}
