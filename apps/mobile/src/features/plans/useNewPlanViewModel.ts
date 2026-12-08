import type { Esdeveniment, Pla } from '@talaia/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { eventDate } from '@/features/calendar/calendarModel';
import { useEventQuery } from '@/features/event/eventRepository';
import {
  eventAppearance,
  eventTypeLabelKey,
  filterIcons,
} from '@/features/calendar/phenomenonAppearance';
import {
  addDays,
  CALENDAR_DAYS,
  dayParts,
  formatHour,
  nightOf,
  rangeHours,
  shortNight,
  stepHour,
} from '@/features/explore/exploreModel';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';
import { useMonthCalendarLabels } from '@/features/explore/useMonthCalendarLabels';
import { useMapPointsQuery } from '@/features/map/mapRepository';
import { usePointBreakdownQuery, usePointDetailQuery } from '@/features/point/pointRepository';
import { elision } from '@/features/recommendations/recommendationsModel';

import {
  buildDraftPlan,
  departsBeforeEnd,
  departureIso,
  draftHours,
  eventFitsDay,
  formatTime,
  HOURS,
  initialDraft,
  isFuture,
  MINUTES,
  nightDeparture,
  type PlanDraft,
  planErrorKey,
  planRow,
  type PointOption,
  searchPoints,
  toDeparture,
} from './planModel';
import { PLANS_KEY, plansRepository, usePlanEventsQuery } from './plansRepository';
import { usePlanCalendar } from './usePlanCalendar';
import { eventSheetBase, type PlanSheet, usePlanCalendarFields } from './usePlanFormFields';

/** Paràmetres de la ruta `/pla/nou`: el punt, i el que la fitxa ja sap (TG-157, TG-315). */
export type NewPlanParams = {
  puntId: string;
  /** Fenomen ja triat (el `id` de `/esdeveniments`). */
  esdevenimentId?: string;
  /** La nit de la fitxa (`YYYY-MM-DD`, el dia del vespre). */
  data?: string;
  /** Inici de la millor franja de la nit (ISO): les hores del pla i la sortida proposada. */
  inici?: string;
  /** Final de la millor franja (ISO). */
  fi?: string;
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * «El teu pla» (pantalla 12A, TG-315): una confirmació amb tot omplert amb el que es mirava. Cada
 * fila obre el full per canviar-la, i el calendari del mòbil fa d'avís per sortir (TG-158).
 */
export function useNewPlanViewModel({ puntId, esdevenimentId, data, inici, fi }: NewPlanParams) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const calendarLabels = useMonthCalendarLabels();
  const calendar = usePlanCalendar();
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );

  const [draft, setDraft] = useState<PlanDraft>(() => initialDraft({ data, inici, fi }));
  const [pastError, setPastError] = useState(false);
  const [sheet, setSheet] = useState<PlanSheet | null>(null);
  const [chosenPoint, setChosenPoint] = useState<PointOption | null>(null);
  const [pointQuery, setPointQuery] = useState('');
  const [eventId, setEventId] = useState(esdevenimentId?.trim() || null);
  // El fenomen ja triat es conserva mentre arriba la llista d'una altra nit.
  const [knownEvent, setKnownEvent] = useState<Esdeveniment | null>(null);
  const [savedPlan, setSavedPlan] = useState<Pla | null>(null);
  // Desat i, si calia, ja al calendari del mòbil: la ruta passa a «Pla desat» (13).
  const [done, setDone] = useState(false);
  const calendarRequest = useRef<{ calendarId: string; eventName: string | null } | null>(null);

  const pointId = chosenPoint?.id ?? puntId;
  const point = usePointDetailQuery(puntId);
  const breakdown = usePointBreakdownQuery(pointId, draft.night);
  const points = useMapPointsQuery(sheet === 'point');
  const place = useCurrentPlaceQuery(false).data;
  const events = usePlanEventsQuery(draft.night);
  const eventList = events.data?.data ?? [];
  const chosenEvent = !eventId
    ? undefined
    : knownEvent?.id === eventId
      ? knownEvent
      : eventList.find((item) => item.id === eventId);
  // El fenomen de la fitxa només es treu si la llista de la nit ha arribat i no hi és. Mentre
  // carrega no es pot desar, i si falla, el pla porta l'id tal com ha arribat (l'API el valida).
  const eventLoading = !!eventId && !chosenEvent && events.isPending;
  const eventToSave = chosenEvent?.id ?? (events.isSuccess ? null : eventId);
  // Si la llista falla, el nom del fenomen que es desa surt del seu detall, com a la fitxa.
  const eventDetail = useEventQuery(
    eventId ?? '',
    i18n.resolvedLanguage ?? 'ca',
    !!eventId && events.isError,
  ).data;
  const eventName = chosenEvent?.nom ?? (eventToSave ? eventDetail?.nom : undefined);

  // `isPending` arriba un render tard: el ref atura el doble toc del mateix instant.
  const sending = useRef(false);
  const create = useMutation({
    mutationFn: plansRepository.create,
    onSuccess: async (plan) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await queryClient.invalidateQueries({ queryKey: PLANS_KEY });
      if (!focused.current) return;
      setSavedPlan(plan);
      if (calendarRequest.current) await syncCalendar(plan);
      else setDone(true);
    },
    onSettled: () => {
      sending.current = false;
    },
  });

  const edit = (next: (current: PlanDraft) => PlanDraft) => {
    setPastError(false);
    create.reset();
    setDraft(next);
  };

  const chooseNight = (night: string) => {
    // Es mou tot el pla: la sortida queda a la mateixa hora de la nit nova.
    edit((current) => ({
      ...current,
      night,
      departure: nightDeparture(night, current.departure.hour, current.departure.minute),
    }));
    // Un fenomen que no toca la nit nova es treu: no té sentit desar «Oriònides» al gener.
    if (chosenEvent && !eventFitsDay(chosenEvent, night)) setEventId(null);
    else if (chosenEvent) setKnownEvent(chosenEvent);
    setSheet(null);
  };

  // Si es mou el començament de les hores, la sortida s'hi mou igual i conserva el marge.
  const setHours = (end: 'from' | 'to', hour: number) =>
    edit((current) => {
      const other = end === 'from' ? 'to' : 'from';
      const hours = { ...current.hours, [end]: hour };
      if (hours[other] === hour) hours[other] = stepHour(hour, end === 'from' ? 1 : -1);
      const shift = draftHours({ ...current, hours }).start - draftHours(current).start;
      const departure = new Date(Date.parse(departureIso(current.departure)) + shift);
      return { ...current, hours, departure: toDeparture(departure) };
    });

  const setDeparture = (next: { hour?: number; minute?: number }) =>
    edit((current) => ({
      ...current,
      departure: nightDeparture(
        current.night,
        next.hour ?? current.departure.hour,
        next.minute ?? current.departure.minute,
      ),
    }));

  const chooseEvent = (item: Esdeveniment | null) => {
    setEventId(item?.id ?? null);
    setKnownEvent(item);
    create.reset();
    setSheet(null);
  };

  const finish = async () => {
    // El calendari pot haver vinculat l'esdeveniment al pla: la llista es torna a llegir.
    await queryClient.invalidateQueries({ queryKey: PLANS_KEY });
    setDone(true);
  };

  const syncCalendar = async (plan: Pla) => {
    const request = calendarRequest.current;
    if (!request) return;
    const title = request.eventName
      ? t('plans.calendar.eventTitleWithPhenomenon', {
          point: plan.punt.nom,
          phenomenon: request.eventName,
        })
      : t('plans.calendar.eventTitle', { point: plan.punt.nom });
    if (await calendar.sync(plan, title, request.calendarId)) await finish();
  };

  const calendarFields = usePlanCalendarFields(calendar, { sheet, setSheet }, create.isPending);
  const past = !isFuture(departureIso(draft.departure));
  const late = !departsBeforeEnd(draft);

  const save = () => {
    if (sending.current || create.isPending || savedPlan) return;
    if (calendarFields.blocking || late || eventLoading) return;
    // L'hora pot haver passat amb la pantalla oberta: es torna a mirar en el moment d'enviar.
    if (!isFuture(departureIso(draft.departure))) {
      setPastError(true);
      return;
    }
    sending.current = true;
    calendarRequest.current =
      calendar.enabled && calendar.selectedId
        ? { calendarId: calendar.selectedId, eventName: eventName ?? null }
        : null;
    create.mutate(buildDraftPlan({ puntId: pointId, esdevenimentId: eventToSave, draft }));
  };

  const pointOptions = useMemo(
    () =>
      searchPoints(
        (points.data?.features ?? []).map(({ properties: { id, nom, municipi } }) => ({
          id,
          nom,
          municipi,
        })),
        pointQuery,
      ),
    [points.data, pointQuery],
  );

  // L'índex de la nit és el millor de les seves hores de nit, com a la fitxa.
  const nightIndex = (breakdown.data?.hores ?? [])
    .filter((entry) => entry.factors?.sol > 0 && Number.isFinite(entry.valor))
    .reduce<number | undefined>(
      (best, entry) => Math.max(best ?? 0, Math.round(Math.min(100, Math.max(0, entry.valor)))),
      undefined,
    );
  const nightLabel = shortNight(t, draft.night);

  /** «Pla desat» (13): el nom del pla com a Els meus plans, i les dues sortides. */
  const doneState = (plan: Pla) => {
    const row = planRow(plan, new Map(eventToSave && eventName ? [[eventToSave, eventName]] : []));
    const name = t('plans.list.rowTitle', {
      phenomenon:
        row.phenomenon ?? t(row.eventLinked ? 'plans.list.eventUnknown' : 'plans.list.starrySky'),
      place: row.place.name,
      context: row.place.article ?? undefined,
    });
    return {
      title: t('plans.saved.title'),
      message: t('plans.saved.message', { name, date: nightLabel }),
      // La tasca s'acaba: el pla ocupa el lloc del modal, i en tancar-lo es torna a la fitxa.
      view: {
        label: t('plans.saved.view'),
        onPress: () =>
          router.replace({ pathname: '/pla/[id]', params: { id: plan.id, des: 'plans' } }),
      },
      back: { label: t('plans.saved.back'), onPress: () => router.back() },
    };
  };
  const time = formatTime(draft.departure.hour, draft.departure.minute);
  const placeName = place?.status === 'ready' ? place.place.name : '';
  const weekdays = t('explore.weekdays', { returnObjects: true }) as string[];
  const monthsShort = t('plans.new.monthsShort', { returnObjects: true }) as string[];
  const dayLabel = (date: string) => {
    const { weekday, day } = dayParts(date);
    return t('plans.new.dayValue', {
      weekday: capitalize(weekdays[weekday] ?? ''),
      day,
      month: monthsShort[Number(date.slice(5, 7)) - 1],
    });
  };
  const eventLabel = (item: Esdeveniment) =>
    t('plans.new.eventValue', {
      type: capitalize(t(`calendar.types.${eventTypeLabelKey(item.tipus)}`)),
      name: item.nom,
    });
  const tonight = nightOf(new Date());
  const pointName =
    chosenPoint?.nom ?? point.data?.nom ?? (point.isError ? t('plans.new.pointUnavailable') : '');
  const errorKey = create.isError ? planErrorKey(create.error) : null;

  return {
    title: t('plans.new.title'),
    subtitle: t('plans.new.subtitle'),
    /** Una tasca: la ✕ tanca sense desar (ADR-0043). */
    close: { onPress: () => router.back() },
    busy: create.isPending || calendar.syncing,
    rows: {
      event: {
        title: t('plans.new.rows.event'),
        value: chosenEvent
          ? chosenEvent.nom
          : !eventId
            ? t('plans.new.anySky')
            : events.isPending
              ? undefined
              : events.isError
                ? t('plans.new.eventsError')
                : t('plans.new.unknownEvent'),
        icon: chosenEvent ? eventAppearance(chosenEvent).icon : filterIcons.meteor,
        onPress: () => setSheet('event'),
      },
      point: {
        title: t('plans.new.rows.point'),
        value: pointName || undefined,
        onPress: () => setSheet('point'),
      },
      night: {
        title: t('plans.new.rows.night'),
        value:
          nightIndex === undefined
            ? nightLabel
            : t('plans.new.nightValue', { date: nightLabel, value: nightIndex }),
        onPress: () => setSheet('date'),
      },
      hours: {
        title: t('plans.new.rows.hours'),
        value: t('explore.when.range', {
          from: formatHour(draft.hours.from),
          to: formatHour(draft.hours.to),
        }),
        onPress: () => setSheet('hours'),
      },
      departure: {
        title: t('plans.new.rows.departure'),
        // D'on surts és la ubicació que l'app ja té: aquí no es demana el permís.
        value: placeName
          ? t('plans.new.departureFrom', { time, place: placeName, context: elision(placeName) })
          : time,
        onPress: () => setSheet('time'),
      },
    },
    timeError: late
      ? t('plans.new.departsAfterEnd')
      : pastError || past
        ? t('plans.new.past')
        : undefined,
    calendar: {
      ...calendarFields.calendar,
      // Al Figma, «Avisa'm per sortir»: no hi ha avisos de sortida, i ho fa el calendari del mòbil.
      label: t('plans.new.calendarLabel'),
      hint: t(calendar.supported ? 'plans.new.calendarHint' : 'plans.calendar.unavailable'),
    },
    saved:
      savedPlan && !done
        ? {
            title: t('plans.calendar.savedTitle'),
            message: calendar.error
              ? t(`plans.calendar.syncErrors.${calendar.error}`)
              : t('plans.calendar.adding'),
            busy: calendar.syncing || calendar.synced || create.isPending,
            retry: { label: t('plans.new.retry'), onPress: () => void syncCalendar(savedPlan) },
            settings:
              calendar.error === 'denied' && !calendar.canAskAgain
                ? {
                    label: t('plans.calendar.settings'),
                    onPress: () => void Linking.openSettings(),
                  }
                : null,
            finish: { label: t('plans.calendar.continue'), onPress: () => void finish() },
          }
        : null,
    done: savedPlan && done ? doneState(savedPlan) : null,
    save: {
      label: create.isPending ? t('plans.new.saving') : t('plans.new.save'),
      disabled:
        create.isPending ||
        past ||
        late ||
        eventLoading ||
        !pointId.trim() ||
        calendarFields.blocking,
      onPress: save,
    },
    error: errorKey ? t(`plans.new.errors.${errorKey}`) : undefined,
    calendarSheet: calendarFields.calendarSheet,
    eventSheet: {
      visible: sheet === 'event',
      title: t('plans.new.rows.event'),
      ...eventSheetBase(t, events, () => setSheet(null)),
      options: [
        {
          id: 'none',
          label: t('plans.new.anySky'),
          hint: undefined as string | undefined,
          icon: filterIcons.all,
          selected: !eventId,
          onPress: () => chooseEvent(null),
        },
        ...eventList.map((item) => ({
          id: item.id,
          label: eventLabel(item),
          hint: dayLabel(eventDate(item)) as string | undefined,
          icon: eventAppearance(item).icon,
          selected: item.id === eventId,
          onPress: () => chooseEvent(item),
        })),
      ],
    },
    pointSheet: {
      visible: sheet === 'point',
      title: t('plans.new.rows.point'),
      closeLabel: t('plans.new.close'),
      onClose: () => setSheet(null),
      search: { label: t('plans.edit.pointSearch'), value: pointQuery, onChange: setPointQuery },
      status: (points.isPending ? 'loading' : points.isError ? 'error' : 'ok') as
        'loading' | 'error' | 'ok',
      errorMessage: t('plans.edit.pointsError'),
      retryLabel: t('plans.new.retry'),
      retry: () => void points.refetch(),
      emptyMessage: t('plans.edit.noPoints'),
      options: pointOptions.map((option) => ({
        id: option.id,
        label: option.nom,
        hint: option.municipi,
        selected: option.id === pointId,
        onPress: () => {
          setChosenPoint(option.id === puntId ? null : option);
          create.reset();
          setSheet(null);
        },
      })),
    },
    nightSheet: {
      visible: sheet === 'date',
      title: t('plans.new.rows.night'),
      closeLabel: t('plans.new.close'),
      onClose: () => setSheet(null),
      value: draft.night,
      today: tonight,
      min: tonight,
      max: addDays(tonight, CALENDAR_DAYS),
      ...calendarLabels,
      onChange: chooseNight,
    },
    hoursSheet: {
      visible: sheet === 'hours',
      title: t('plans.new.rows.hours'),
      hours: HOURS,
      format: formatHour,
      wheels: (['from', 'to'] as const).map((end) => ({
        end,
        label: t(`explore.rangeSheet.${end}`),
        value: draft.hours[end],
        onChange: (hour: number) => setHours(end, hour),
      })),
      duration: t('explore.rangeSheet.duration', {
        count: rangeHours(draft.hours.from, draft.hours.to),
      }),
      doneLabel: t('plans.new.done'),
      onClose: () => setSheet(null),
    },
    departureSheet: {
      visible: sheet === 'time',
      title: t('plans.new.rows.departure'),
      doneLabel: t('plans.new.done'),
      hourLabel: t('plans.new.hour'),
      minuteLabel: t('plans.new.minute'),
      hours: HOURS,
      minutes: MINUTES,
      hour: draft.departure.hour,
      minute: draft.departure.minute,
      onHourChange: (hour: number) => setDeparture({ hour }),
      onMinuteChange: (minute: number) => setDeparture({ minute }),
      onClose: () => setSheet(null),
    },
  };
}

export type NewPlanViewModel = ReturnType<typeof useNewPlanViewModel>;
