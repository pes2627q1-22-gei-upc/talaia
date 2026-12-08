import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CalendarMonth } from '@/shared/ui/calendarGrid';

import {
  addDays,
  CALENDAR_DAYS,
  dayParts,
  defaultSettings,
  formatHour,
  HOURS,
  isDefaultRange,
  nightOf,
  rangeHours,
  type SearchSettings,
  stepHour,
  TRAVEL,
  travelParts,
} from './exploreModel';
import { useOriginField } from './useOriginField';

type Place = NonNullable<ReturnType<typeof useOriginField>['place']>;

/** Quin full hi ha obert: «Ajusta la cerca» o un dels dos que s'hi obren a sobre. */
type OpenSheet = 'adjust' | 'calendar' | 'range' | null;

/**
 * «Ajusta la cerca» (pantalla 07B): quina nit, les hores, d'on surts i fins on. Comença amb
 * `initial` cada cop que s'obre i, amb «Mostra els resultats», crida `onApply` amb els valors i la
 * ubicació actual (`null` si encara no se sap). La fan servir Explora i els resultats.
 */
export function useAdjustSearch(
  initial: SearchSettings,
  /** Torna `false` si no es pot aplicar (sense ubicació a Explora): llavors el full no es tanca. */
  onApply: (settings: SearchSettings, place: Place | null) => boolean,
) {
  const { t, i18n } = useTranslation();
  const [settings, setSettings] = useState(initial);
  const [open, setOpen] = useState<OpenSheet>(null);
  const { origin, place } = useOriginField();
  const tonight = nightOf(new Date());
  const tomorrow = addDays(tonight, 1);
  // Una nit que ja ha passat (l'app ha estat oberta dies) torna a ser aquesta nit.
  const night = settings.night < tonight ? tonight : settings.night;

  const weekdays = t('explore.weekdays', { returnObjects: true }) as string[];
  const months = t('explore.calendar.months', { returnObjects: true }) as string[];
  const monthsShort = t('explore.calendar.monthsShort', { returnObjects: true }) as string[];
  const monthsOf = t('explore.calendar.monthsOf', { returnObjects: true }) as string[];
  const monthOfDate = (date: string) => Number(date.slice(5, 7)) - 1;
  const dateLabel = (date: string) => {
    const { weekday, day } = dayParts(date);
    return t('explore.when.picked', {
      weekday: weekdays[weekday],
      day,
      month: monthsShort[monthOfDate(date)],
    });
  };
  const nightLabel = (date: string) =>
    date === tonight
      ? t('explore.adjust.tonight')
      : date === tomorrow
        ? t('explore.adjust.tomorrow')
        : dateLabel(date);

  // Sempre tres botons: «Aquesta nit», «Demà» i el tercer, que diu «Un altre dia» fins que se'n tria
  // un i llavors en mostra la data (si n'aparegués un quart, la fila canviaria de mida).
  const picked = night !== tonight && night !== tomorrow;
  const nights = [tonight, tomorrow];
  const update = (changes: Partial<SearchSettings>) =>
    setSettings((current) => ({ ...current, ...changes }));

  // La franja dura almenys una hora: si una roda arriba a l'hora de l'altra, és l'altra la que es mou.
  const setRangeEnd = (end: 'from' | 'to', hour: number) =>
    setSettings((current) => {
      const other = end === 'from' ? 'to' : 'from';
      const range = { ...current.range, [end]: hour };
      if (range[other] === hour) range[other] = stepHour(hour, end === 'from' ? 1 : -1);
      return { ...current, range };
    });

  const travelText = (total: number) => {
    const { hours, minutes } = travelParts(total);
    if (!hours) return t('explore.travel.minutes', { minutes });
    return minutes
      ? t('explore.travel.hoursMinutes', { hours, minutes })
      : t('explore.travel.hours', { hours });
  };
  const travelLabel = travelText(settings.travel);
  const rangeLabel = t('explore.when.range', {
    from: formatHour(settings.range.from),
    to: formatHour(settings.range.to),
  });
  const allNight = isDefaultRange(settings.range);

  return {
    /** Els valors que s'aplicaran, sota el cercador d'Explora: «Aquesta nit · 2 h 30 min en cotxe». */
    summary: `${nightLabel(initial.night < tonight ? tonight : initial.night)} · ${travelText(initial.travel)}`,
    open: () => {
      setSettings(initial);
      setOpen('adjust');
    },
    sheet: {
      // Els fulls del calendari i de les hores s'obren en lloc d'aquest, i en tancar-se hi tornen.
      visible: open === 'adjust',
      title: t('explore.adjust.title'),
      closeLabel: t('explore.calendar.close'),
      onClose: () => setOpen(null),
      reset: {
        label: t('explore.adjust.reset'),
        onPress: () => setSettings(defaultSettings(new Date())),
      },
      night: {
        title: t('explore.adjust.night'),
        options: [
          ...nights.map(nightLabel),
          picked ? dateLabel(night) : t('explore.adjust.otherDay'),
        ],
        selectedIndex: picked ? nights.length : nights.indexOf(night),
        // El tercer obre el calendari; fins que no s'hi tria un dia, es queda la nit d'abans.
        onChange: (index: number) => {
          const chosen = nights[index];
          if (chosen) update({ night: chosen });
          else setOpen('calendar');
        },
        onReselect: (index: number) => {
          if (index >= nights.length) setOpen('calendar');
        },
      },
      hours: {
        title: t('explore.adjust.hours'),
        label: allNight ? t('explore.adjust.allNight') : rangeLabel,
        hint: allNight ? rangeLabel : '',
        accessibilityLabel: `${t('explore.adjust.hours')}: ${allNight ? `${t('explore.adjust.allNight')}, ${rangeLabel}` : rangeLabel}`,
        onPress: () => setOpen('range'),
      },
      origin: { title: t('explore.adjust.origin'), ...origin },
      travel: {
        title: t('explore.adjust.distance'),
        label: travelLabel,
        value: settings.travel,
        min: TRAVEL.min,
        max: TRAVEL.max,
        step: TRAVEL.step,
        onChange: (travel: number) => update({ travel }),
      },
      cta: {
        label: t('explore.adjust.cta'),
        onPress: () => {
          if (onApply({ ...settings, night }, place)) setOpen(null);
        },
      },
    },
    calendar: {
      visible: open === 'calendar',
      title: t('explore.calendar.title'),
      closeLabel: t('explore.calendar.close'),
      value: night,
      today: tonight,
      min: tonight,
      max: addDays(tonight, CALENDAR_DAYS),
      firstDay: (i18n.language === 'en' ? 0 : 1) as 0 | 1,
      weekdayNames: weekdays,
      formatTitle: ({ year, month }: CalendarMonth) =>
        t('explore.calendar.month', { month: months[month], year }),
      dayLabel: (date: string) =>
        t('explore.calendar.day', {
          day: Number(date.slice(8, 10)),
          month: monthsOf[monthOfDate(date)],
        }),
      previousLabel: t('explore.calendar.previous'),
      nextLabel: t('explore.calendar.next'),
      onChange: (date: string) => {
        update({ night: date });
        setOpen('adjust');
      },
      onClose: () => setOpen('adjust'),
    },
    rangeSheet: {
      visible: open === 'range',
      title: t('explore.rangeSheet.title'),
      hours: HOURS,
      format: formatHour,
      wheels: (['from', 'to'] as const).map((end) => ({
        end,
        label: t(`explore.rangeSheet.${end}`),
        value: settings.range[end],
        onChange: (hour: number) => setRangeEnd(end, hour),
      })),
      duration: t('explore.rangeSheet.duration', {
        count: rangeHours(settings.range.from, settings.range.to),
      }),
      doneLabel: t('explore.rangeSheet.done'),
      onClose: () => setOpen('adjust'),
    },
    /** Per a «Aquesta setmana al cel» i les seves files: «dg. 13 des.». */
    dateLabel,
  };
}

export type AdjustSearch = ReturnType<typeof useAdjustSearch>;
