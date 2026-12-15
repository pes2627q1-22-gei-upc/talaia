import type { Esdeveniment } from '@talaia/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { openSky, skyParamsForEvent } from '@/features/arView/skyRoute';
import { useEventQuery } from '@/features/event/eventRepository';
import { useEventRecommendations } from '@/features/event/useEventRecommendations';

import type { ColorToken } from '@/core/theme/tokens';
import {
  isoDate,
  monthIndex,
  monthOf,
  shiftMonth,
  type CalendarMonth,
} from '@/shared/ui/calendarGrid';

import {
  CALENDAR_FILTERS,
  cataloniaDate,
  eventDate,
  eventDays,
  eventsByDate,
  calendarWindowBounds,
  eventFilter,
  featuredEvent,
  filterEvents,
  millisecondsUntilNextCataloniaDay,
  monthBounds,
  orderEventsAroundToday,
  type CalendarFilter,
} from './calendarModel';
import {
  useCalendarEventsQuery,
  useCalendarPreviewEventsQuery,
  useUpcomingEventsQuery,
} from './calendarRepository';
import { eventAppearance, eventTypeLabelKey, filterColors } from './phenomenonAppearance';

export function useCalendarViewModel() {
  const { t, i18n } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const [today, setToday] = useState(() => cataloniaDate(new Date().toISOString()));
  useEffect(() => {
    let active = AppState.currentState !== 'background';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const syncToday = () => {
      if (timer) clearTimeout(timer);
      if (!active) return;
      const now = new Date();
      setNow(now.getTime());
      setToday(cataloniaDate(now.toISOString()));
      timer = setTimeout(syncToday, millisecondsUntilNextCataloniaDay(now) + 50);
    };
    syncToday();
    const clock = setInterval(() => setNow(Date.now()), 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      active = state === 'active';
      syncToday();
    });
    return () => {
      active = false;
      clearInterval(clock);
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  const [requestedMonth, setMonth] = useState(() => monthOf(today));
  const [selectedFilters, setSelectedFilters] = useState<Exclude<CalendarFilter, 'all'>[]>([]);
  const filter: CalendarFilter = selectedFilters.length === 1 ? selectedFilters[0]! : 'all';
  const [showPastPreference, setShowPast] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [requestedDay, setSelectedDay] = useState<string | null>(null);
  const currentMonth = monthOf(today);
  const earliestMonth = shiftMonth(currentMonth, -1);
  const minDate = isoDate(earliestMonth.year, earliestMonth.month, 1);
  const month =
    monthIndex(requestedMonth) < monthIndex(earliestMonth) ? earliestMonth : requestedMonth;
  const pastMonth = monthIndex(month) < monthIndex(currentMonth);
  const showPast = pastMonth || showPastPreference;
  const selectedDay = requestedDay && requestedDay >= minDate ? requestedDay : null;
  const [monthOpen, setMonthOpen] = useState(false);
  const [draftMonth, setDraftMonth] = useState<CalendarMonth>(() => monthOf(today));
  const [draftDay, setDraftDay] = useState<string | null>(null);
  const preview = useCalendarPreviewEventsQuery(draftMonth, monthOpen);
  const query = useCalendarEventsQuery(month);
  const upcoming = useUpcomingEventsQuery(today);
  const filterSelected = (items: Esdeveniment[]) =>
    filterEvents(items, 'all').filter(
      (event) => selectedFilters.length === 0 || selectedFilters.includes(eventFilter(event.tipus)),
    );
  const featured = featuredEvent(filterSelected(upcoming.data?.data ?? []), now);
  const recommendations = useEventRecommendations(featured);
  // «Apunta al cel» (TG-247): la llista no porta `objectiuCel`; el detall és el mateix que obrirà
  // la fitxa (memòria cau compartida). Mentre no arriba, o si falla, el botó no surt.
  const featuredDetail = useEventQuery(
    featured?.id ?? '',
    i18n.resolvedLanguage ?? 'ca',
    !!featured,
  );
  const featuredSky =
    featured && featuredDetail.data?.id === featured.id
      ? skyParamsForEvent(featuredDetail.data)
      : null;
  const previousMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);
  const visibleByStatus = (items: Esdeveniment[], includePast = showPast) =>
    includePast ? items : items.filter((event) => Date.parse(event.fi) >= now);
  const events = visibleByStatus(filterSelected(query.data?.data ?? []));
  const visibleBounds = calendarWindowBounds(month);
  const eventsByDay = eventsByDate(events, visibleBounds.from, visibleBounds.to);
  const markersFor = (days: Map<string, Esdeveniment[]>) =>
    new Map<string, ColorToken[]>(
      [...days]
        .map(
          ([day, dayEvents]) =>
            [
              day,
              [
                ...new Set(
                  dayEvents
                    .filter((event) => eventDate(event) === day)
                    .map((event) => filterColors[eventFilter(event.tipus)]),
                ),
              ],
            ] as [string, ColorToken[]],
        )
        .filter(([, markers]) => markers.length > 0),
    );
  const markersByDay = markersFor(eventsByDay);
  const previewBounds = calendarWindowBounds(draftMonth);
  const previewDays = eventsByDate(
    visibleByStatus(
      filterSelected(preview.data?.data ?? []),
      monthIndex(draftMonth) < monthIndex(currentMonth) || showPastPreference,
    ),
    previewBounds.from,
    previewBounds.to,
  );
  const bounds = monthBounds(month);
  const visibleEvents = orderEventsAroundToday(
    events.filter((event) => {
      const days = eventDays(event);
      return selectedDay
        ? days.from <= selectedDay && selectedDay <= days.to
        : days.from <= bounds.to && days.to >= bounds.from;
    }),
    today,
  );
  if (selectedDay) {
    visibleEvents.sort(
      (a, b) =>
        Number(!!b.maxim && eventDate(b) === selectedDay) -
        Number(!!a.maxim && eventDate(a) === selectedDay),
    );
  }
  const locale =
    i18n.resolvedLanguage === 'es' ? 'es-ES' : i18n.resolvedLanguage === 'en' ? 'en-GB' : 'ca-ES';
  const formatMonth = (target: CalendarMonth) =>
    `${new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(target.year, target.month, 1))} ${target.year}`;
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long' }).format(
    new Date(month.year, month.month, 1),
  );
  const adjacentMonthLabel = (targetMonth: typeof month) =>
    new Intl.DateTimeFormat(locale, { month: 'short' })
      .format(new Date(targetMonth.year, targetMonth.month, 1))
      .replace(/\.$/, '');
  const formatDay = (day: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(
      new Date(`${day}T12:00:00`),
    );
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short' });
  const shortDay = (day: string, includeYear: boolean) =>
    new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      ...(includeYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    }).format(new Date(`${day}T12:00:00Z`));
  const activeFilterLabel =
    selectedFilters.length > 1
      ? t('calendar.multipleFilters', { count: selectedFilters.length })
      : t(`calendar.filters.${filter}`);
  // Files ja preparades: la vista no tradueix ni formata (MVVM).
  const rows = visibleEvents.map((event) => {
    const date = eventDate(event);
    return {
      id: event.id,
      name: event.nom,
      description: event.descripcio,
      period:
        eventDays(event).from !== eventDays(event).to
          ? t('calendar.activePeriod', {
              from: shortDay(
                eventDays(event).from,
                eventDays(event).from.slice(0, 4) !== eventDays(event).to.slice(0, 4),
              ),
              to: shortDay(
                eventDays(event).to,
                eventDays(event).from.slice(0, 4) !== eventDays(event).to.slice(0, 4),
              ),
            })
          : null,
      day: Number(date.slice(-2)),
      month: shortMonth.format(new Date(`${date}T12:00:00`)),
      past: Date.parse(event.fi) < now,
      selected: !!selectedDay && !!event.maxim && date === selectedDay,
      icon: eventAppearance(event).icon,
    };
  });

  const changeMonth = (delta: number) => {
    const next = shiftMonth(month, delta);
    if (monthIndex(next) < monthIndex(earliestMonth)) return;
    setMonth(next);
    setSelectedDay(null);
    setFilterMenuOpen(false);
  };
  const selectMonth = (next: CalendarMonth) => {
    if (monthIndex(next) < monthIndex(earliestMonth)) return;
    setMonth(next);
    setSelectedDay(null);
    setFilterMenuOpen(false);
  };
  const weekdays = t('calendar.weekdays', { returnObjects: true }) as string[];

  return {
    title: t('calendar.title'),
    subtitle: t('calendar.subtitle'),
    featured,
    featuredDay: featured ? Number(eventDate(featured).slice(-2)) : null,
    featuredMonth: featured ? shortMonth.format(new Date(`${eventDate(featured)}T12:00:00`)) : '',
    featuredRecommendations: {
      ...recommendations,
      onPress: () => void recommendations.onPress(featured ? formatDay(eventDate(featured)) : ''),
    },
    /** «Apunta al cel» (TG-247), secundari al costat d'«On veure-ho»; sense objectiu, no surt. */
    featuredSky: featuredSky
      ? {
          label: t('event.pointSky'),
          variant: 'secondary' as const,
          onPress: () => openSky(featuredSky),
        }
      : null,
    monthPicker: {
      visible: monthOpen,
      month: draftMonth,
      day: draftDay,
      markersByDay: markersFor(previewDays),
      previousLabel: `${t('calendar.previous')}: ${adjacentMonthLabel(shiftMonth(draftMonth, -1))}`,
      nextLabel: `${t('calendar.next')}: ${adjacentMonthLabel(shiftMonth(draftMonth, 1))}`,
      open: () => {
        setDraftMonth(month);
        setDraftDay(selectedDay);
        setMonthOpen(true);
      },
      close: () => setMonthOpen(false),
      selectMonth: (target: CalendarMonth) => {
        setDraftMonth(target);
        setDraftDay(null);
      },
      selectDay: (day: string) => setDraftDay((current) => (current === day ? null : day)),
      currentMonth: () => {
        setDraftMonth(monthOf(today));
        setDraftDay(null);
      },
      confirm: () => {
        selectMonth(draftMonth);
        setSelectedDay(draftDay);
        setMonthOpen(false);
      },
    },
    month,
    minDate,
    monthLabel: `${monthName} ${month.year}`,
    formatMonth,
    monthNavLabel: (direction: 'previous' | 'next', target: CalendarMonth) =>
      `${t(`calendar.${direction}`)}: ${adjacentMonthLabel(target)}`,
    weekdayNames: [weekdays[6]!, ...weekdays.slice(0, 6)],
    firstDay: (i18n.resolvedLanguage === 'en' ? 0 : 1) as 0 | 1,
    previousMonthLabel: adjacentMonthLabel(previousMonth),
    nextMonthLabel: adjacentMonthLabel(nextMonth),
    labels: {
      previous: `${t('calendar.previous')}: ${adjacentMonthLabel(previousMonth)}`,
      next: `${t('calendar.next')}: ${adjacentMonthLabel(nextMonth)}`,
      allMonth: t('calendar.allMonth'),
      filterButton: `${t('calendar.filterLabel', { filter: activeFilterLabel })}${
        showPast ? `, ${t('calendar.showPast')}` : ''
      }`,
      error: t('calendar.error'),
      retry: t('calendar.retry'),
      past: t('event.past'),
      week: t(
        featured && Date.parse(featured.maxim ?? featured.inici) - now >= 7 * 86_400_000
          ? 'calendar.nextEvent'
          : 'calendar.thisWeek',
      ),
      month: t('calendar.monthToggle'),
      day: (day: number) => t('calendar.selectedDay', { day }),
      viewMonth: t('calendar.viewMonth'),
      viewDay: t('calendar.viewDay'),
      closeMonth: t('calendar.closeMonth'),
      showDescription: t('calendar.showDescription'),
      hideDescription: t('calendar.hideDescription'),
      currentMonth: t('calendar.currentMonth'),
      done: t('calendar.done'),
      filterTitle: t('calendar.filterTitle'),
      closeFilter: t('calendar.closeFilter'),
      showPast: t('calendar.showPast'),
      pastMonthExplanation: t('calendar.pastMonthExplanation'),
    },
    today,
    selectedDay,
    selectMonth,
    dayLabel: (day: string) => {
      const label = formatDay(day);
      const dayEvents = previewDays.get(day) ?? [];
      return dayEvents.length
        ? t('calendar.dayWithEvents', {
            day: label,
            count: dayEvents.length,
            types: [
              ...new Set(
                dayEvents.map((event) => t(`calendar.types.${eventTypeLabelKey(event.tipus)}`)),
              ),
            ].join(', '),
          })
        : label;
    },
    selectDay: (day: string) => {
      setSelectedDay((current) => (current === day ? null : day));
      setFilterMenuOpen(false);
    },
    clearSelectedDay: () => setSelectedDay(null),
    canGoPreviousMonth: monthIndex(month) > monthIndex(earliestMonth),
    previousMonth: () => changeMonth(-1),
    nextMonth: () => changeMonth(1),
    filter,
    selectedFilters,
    showPast,
    showPastPreference,
    pastMonth,
    toggleShowPast: () => {
      if (!pastMonth) setShowPast((current) => !current);
    },
    filterMenuOpen,
    activeFilterLabel,
    activeFilterShortLabel: t(`calendar.filterShort.${filter}`),
    filters: CALENDAR_FILTERS.map((value) => ({ value, label: t(`calendar.filters.${value}`) })),
    toggleFilterMenu: () => setFilterMenuOpen((open) => !open),
    closeFilterMenu: () => setFilterMenuOpen(false),
    selectFilter: (value: CalendarFilter) => {
      setSelectedFilters((current) =>
        value === 'all'
          ? []
          : current.includes(value)
            ? current.filter((item) => item !== value)
            : [...current, value],
      );
    },
    events: rows,
    /** Fitxa del fenomen (HU10, mockup 09). */
    openEvent: (id: string) => router.push({ pathname: '/calendari/[id]', params: { id } }),
    eventsByDay,
    markersByDay,
    emptyMessage:
      selectedDay && selectedDay < today && !showPast
        ? t('calendar.hiddenPastDay')
        : t(
            `calendar.empty.${showPast ? (selectedDay ? 'day' : 'month') : selectedDay ? 'upcomingDay' : 'upcomingMonth'}`,
          ),
    isLoading: query.isPending,
    isError: query.isError,
    retry: () => {
      void query.refetch();
    },
  };
}
