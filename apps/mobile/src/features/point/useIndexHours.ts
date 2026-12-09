import { defaultNight, type IndexHora } from '@talaia/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { dayParts } from '@/features/explore/exploreModel';

import { twoDigitHours } from './pointModel';

const HOUR_MS = 60 * 60 * 1000;

/** «a la 01:00», però «a les 23:00» (com a la fitxa de l'esdeveniment). */
const oneOClock = (time: string) => (time.startsWith('01:') ? 'oneOClock' : undefined);

type Level = 'tap' | 'jus' | 'ras';
const factorLevel = (value: number): Level => (value < 40 ? 'tap' : value < 70 ? 'jus' : 'ras');
/**
 * La humitat va de 70 a 100 (el factor no baixa de 0,7): amb les franges dels altres factors
 * sortiria sempre en verd, fins i tot quan treu un 30 % a l'índex. Té les seves: 100 no resta res.
 */
const humidityLevel = (value: number): Level =>
  value === 100 ? 'ras' : value >= 85 ? 'jus' : 'tap';

/**
 * Els factors de l'índex (ADR-0018, v1; ADR-0038, v2), en l'ordre del mockup 05. La humitat només
 * hi és a la v2, i el Sol, al final.
 */
const FACTORS = [
  { key: 'nuvols', icon: 'cloud', label: 'clouds' },
  { key: 'foscor', icon: 'sparkle', label: 'darkness' },
  { key: 'lluna', icon: 'moon', label: 'moon' },
  { key: 'humitat', icon: 'drop', label: 'humidity' },
  { key: 'sol', icon: 'sun', label: 'sun' },
] as const;

/**
 * Les hores de nit d'un índex hora a hora, amb els factors de cadascuna, la millor franja i l'hora
 * que es tria per defecte (HU04, mockup 05). Les comparteixen la fitxa d'un punt i el full d'un lloc
 * qualsevol (HU52). `indexTime` és l'hora de l'índex de dalt, si n'hi ha; `dayLabels` marca el dia a
 * la primera hora de cada nit, per quan n'hi ha més d'una.
 */
export function useIndexHours(
  entries: readonly IndexHora[] | undefined,
  indexTime: string | undefined,
  currentHour: number,
  { dayLabels = false }: { dayLabels?: boolean } = {},
) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? 'ca';
  const nightLabel = useCallback(
    (night: string) => {
      const { weekday, day } = dayParts(night);
      const weekdays = t('explore.weekdays', { returnObjects: true }) as string[];
      return `${weekdays[weekday]} ${day}`;
    },
    [t],
  );
  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Madrid',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  const hourFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  const clockFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  // Desglossament d'aquesta nit (HU04, mockup 05): només les hores de nit, és a dir, les que el
  // Sol no anul·la; cada hora porta els seus factors tal com els dona l'API, de 0 a 100.
  const hours = useMemo(() => {
    const factorRows = (entry: IndexHora) =>
      FACTORS.flatMap(({ key, icon, label }) => {
        const raw = entry.factors[key];
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return [];
        const value = Math.round(Math.min(1, Math.max(0, raw)) * 100);
        // El Sol només s'explica quan resta: al crepuscle.
        if (key === 'sol' && value === 100) return [];
        const level = key === 'humitat' ? humidityLevel(value) : factorLevel(value);
        const hint =
          key === 'foscor' && entry.foscorEstimada
            ? t('point.darknessEstimated')
            : key === 'sol'
              ? t('point.factorHints.sol')
              : key === 'lluna' && value === 100
                ? t('point.factorHints.lluna.none')
                : key === 'humitat'
                  ? t(
                      value === 100
                        ? 'point.factorHints.humitat.none'
                        : 'point.factorHints.humitat.some',
                    )
                  : t(`point.factorHints.${key}.${level}`);
        // La cita de l'SMC és una condició d'ús de la XEMA (ADR-0025): va a part de la pista, que
        // continua dient si la humitat resta o no.
        const note =
          key === 'humitat' && entry.humitatCorregida ? t('point.humidityCorrected') : undefined;
        return [{ key, icon, label: t(`point.${label}`), hint, note, value, level }];
      });
    return [...(entries ?? [])]
      .filter((entry) => Number.isFinite(Date.parse(entry.hora)) && entry.factors?.sol > 0)
      .sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora))
      .map((entry) => ({
        id: entry.hora,
        label: twoDigitHours(hourFormatter.format(new Date(entry.hora))),
        time: twoDigitHours(clockFormatter.format(new Date(entry.hora))),
        date: dateTimeFormatter.format(new Date(entry.hora)),
        value: Math.round(Math.min(100, Math.max(0, entry.valor))),
        level: entry.franja,
        factors: factorRows(entry),
        // Explica el número de la barra triada (troballa 9 de TG-264).
        factorsTitle: (() => {
          const time = twoDigitHours(clockFormatter.format(new Date(entry.hora)));
          return t('point.factorsAt', {
            time,
            value: Math.round(Math.min(100, Math.max(0, entry.valor))),
            context: oneOClock(time),
          });
        })(),
        accessibilityLabel: t('point.hourA11y', {
          time: dateTimeFormatter.format(new Date(entry.hora)),
          value: Math.round(Math.min(100, Math.max(0, entry.valor))),
          level: t(`index.level.${entry.franja}`),
        }),
      }));
  }, [entries, clockFormatter, dateTimeFormatter, hourFormatter, t]);
  const bestPeriod = useMemo(() => {
    const best = hours.reduce<(typeof hours)[number] | undefined>(
      (current, hour) => (!current || hour.value > current.value ? hour : current),
      undefined,
    );
    return best && best.level !== 'tap'
      ? (() => {
          const bestIndex = hours.findIndex((hour) => hour.id === best.id);
          let first = bestIndex;
          let last = bestIndex;
          while (
            first > 0 &&
            hours[first - 1]?.level === best.level &&
            Date.parse(hours[first]!.id) - Date.parse(hours[first - 1]!.id) <= 90 * 60 * 1000
          ) {
            first -= 1;
          }
          while (
            last < hours.length - 1 &&
            hours[last + 1]?.level === best.level &&
            Date.parse(hours[last + 1]!.id) - Date.parse(hours[last]!.id) <= 90 * 60 * 1000
          ) {
            last += 1;
          }
          const finalTimestamp = Date.parse(hours[last]!.id);
          const previousTimestamp = last > first ? Date.parse(hours[last - 1]!.id) : undefined;
          const duration = previousTimestamp ? finalTimestamp - previousTimestamp : 60 * 60 * 1000;
          const formatTime = (timestamp: number) =>
            twoDigitHours(clockFormatter.format(new Date(timestamp)));
          return {
            // L'inici i el final en ISO, perquè «Crea un pla» proposi la franja.
            start: hours[first]!.id,
            end: new Date(finalTimestamp + duration).toISOString(),
            value: best.value,
            from: formatTime(Date.parse(hours[first]!.id)),
            to: formatTime(finalTimestamp + duration),
            hourIds: new Set(hours.slice(first, last + 1).map((hour) => hour.id)),
          };
        })()
      : undefined;
  }, [hours, clockFormatter]);
  const indexTimestamp = indexTime ? Date.parse(indexTime) : Number.NaN;
  const indexIsNow = Math.floor(indexTimestamp / HOUR_MS) === currentHour;
  // L'hora de l'índex de dalt, si és de nit (de dia no surt a la gràfica).
  const indexHourId = hours.find(
    (hour) => Math.floor(Date.parse(hour.id) / HOUR_MS) === Math.floor(indexTimestamp / HOUR_MS),
  )?.id;
  // La millor hora de la nit (la primera si n'hi ha d'empatades).
  const bestHourId = hours.reduce<(typeof hours)[number] | undefined>(
    (best, hour) => (!best || hour.value > best.value ? hour : best),
    undefined,
  )?.id;
  const displayHours = useMemo(
    () =>
      hours.map((hour, index) => ({
        ...hour,
        // Diu de quina hora és la puntuació de sota quan és la d'ara o la millor, perquè no es
        // confongui amb la de dalt (troballa 21 de les proves del Sprint 2, TG-298).
        tag:
          indexIsNow && hour.id === indexHourId
            ? t('point.hourNow', { time: hour.time })
            : hour.id === bestHourId
              ? t('point.bestOfNight', { time: hour.time })
              : undefined,
        isBest: bestPeriod?.hourIds.has(hour.id) ?? false,
        // Amb més d'una nit (el full d'un lloc, 48 h), la primera hora de cada nit diu de quin dia és.
        // La nit va de migdia a migdia: al desembre, les 07:00 encara són de la nit d'abans.
        dayLabel:
          dayLabels &&
          defaultNight(new Date(hour.id)) !== defaultNight(new Date(hours[index - 1]?.id ?? 0))
            ? nightLabel(defaultNight(new Date(hour.id)))
            : undefined,
        accessibilityLabel: bestPeriod?.hourIds.has(hour.id)
          ? t('point.bestHourWithStatusA11y', { label: hour.accessibilityLabel })
          : hour.accessibilityLabel,
      })),
    [hours, bestPeriod, indexIsNow, indexHourId, bestHourId, dayLabels, nightLabel, t],
  );
  // El valor és el màxim de la franja, no de totes les hores: el text ho diu així (TG-264).
  const bestWindow = bestPeriod
    ? { value: bestPeriod.value, from: bestPeriod.from, to: bestPeriod.to }
    : undefined;
  // Per defecte, la de l'índex de dalt, perquè les dues xifres coincideixin; de dia, la millor.
  const defaultHourId = indexHourId ?? bestHourId;
  return {
    hours: displayHours,
    defaultHourId,
    bestHourId,
    bestPeriod,
    bestWindow,
    indexIsNow,
    indexTimestamp,
    clockFormatter,
    dateTimeFormatter,
    nightLabel,
  };
}

export type IndexHour = ReturnType<typeof useIndexHours>['hours'][number];

/** L'hora en curs (hores des de 1970), que canvia sola en començar cada hora. */
export function useCurrentHour() {
  const [hour, setHour] = useState(() => Math.floor(Date.now() / HOUR_MS));
  useEffect(() => {
    const timer = setTimeout(
      () => setHour(Math.floor(Date.now() / HOUR_MS)),
      (hour + 1) * HOUR_MS - Date.now(),
    );
    return () => clearTimeout(timer);
  }, [hour]);
  return hour;
}
