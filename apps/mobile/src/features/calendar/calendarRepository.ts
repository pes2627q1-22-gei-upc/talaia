import type { EsdevenimentsResponse } from '@talaia/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { apiGet } from '@/core/api/httpClient';
import type { CalendarMonth } from '@/shared/ui/calendarGrid';

import { calendarWindowBounds } from './calendarModel';

export function fetchCalendarEvents(month: CalendarMonth) {
  const { from, to } = calendarWindowBounds(month);
  return apiGet<EsdevenimentsResponse>('/esdeveniments', { des_de: from, fins_a: to });
}

export function useCalendarEventsQuery(month: CalendarMonth, enabled = true) {
  const { i18n } = useTranslation();
  return useQuery({
    queryKey: ['calendar', i18n.resolvedLanguage ?? 'ca', month.year, month.month],
    enabled,
    queryFn: () => fetchCalendarEvents(month),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

export function useCalendarPreviewEventsQuery(month: CalendarMonth, enabled: boolean) {
  return useCalendarEventsQuery(month, enabled);
}

/** Pròxims fenòmens, independentment del mes que s'estigui consultant. */
export function useUpcomingEventsQuery(today: string) {
  const { i18n } = useTranslation();
  const end = new Date(`${today}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 365);
  return useQuery({
    queryKey: ['calendar-upcoming', i18n.resolvedLanguage ?? 'ca', today],
    queryFn: () =>
      apiGet<EsdevenimentsResponse>(
        '/esdeveniments',
        {
          des_de: today,
          fins_a: end.toISOString().slice(0, 10),
        },
        { headers: { 'Accept-Language': i18n.resolvedLanguage ?? 'ca' } },
      ),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}
