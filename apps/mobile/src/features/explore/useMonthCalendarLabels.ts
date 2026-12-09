import { useTranslation } from 'react-i18next';

import type { CalendarMonth } from '@/shared/ui/calendarGrid';

/** Els textos de `MonthCalendar` que comparteixen els fulls per triar una nit. */
export function useMonthCalendarLabels() {
  const { t, i18n } = useTranslation();
  const months = t('explore.calendar.months', { returnObjects: true }) as string[];
  const monthsOf = t('explore.calendar.monthsOf', { returnObjects: true }) as string[];
  return {
    firstDay: (i18n.language === 'en' ? 0 : 1) as 0 | 1,
    weekdayNames: t('explore.weekdays', { returnObjects: true }) as string[],
    formatTitle: ({ year, month }: CalendarMonth) =>
      t('explore.calendar.month', { month: months[month], year }),
    dayLabel: (date: string) =>
      t('explore.calendar.day', {
        day: Number(date.slice(8, 10)),
        month: monthsOf[Number(date.slice(5, 7)) - 1],
      }),
    previousLabel: t('explore.calendar.previous'),
    nextLabel: t('explore.calendar.next'),
  };
}
