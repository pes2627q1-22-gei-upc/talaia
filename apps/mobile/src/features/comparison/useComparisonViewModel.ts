import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMapPointsQuery } from '../map/mapRepository';

import { useComparisonQuery } from './comparisonRepository';

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function useComparisonViewModel() {
  const { i18n, t } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'ca';
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<string[]>([]);
  const catalog = useMapPointsQuery(submitted.length === 0);
  const comparison = useComparisonQuery(submitted);

  const points = useMemo(() => {
    const term = fold(search);
    return (catalog.data?.features ?? [])
      .map(({ properties }) => properties)
      .filter(
        ({ id, nom, municipi }) =>
          selected.includes(id) || fold(nom + ' ' + municipi).includes(term),
      )
      .sort((a, b) => {
        const selectionOrder = Number(selected.includes(b.id)) - Number(selected.includes(a.id));
        return selectionOrder || a.nom.localeCompare(b.nom, language);
      });
  }, [catalog.data, language, search, selected]);

  const hourFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        timeZone: 'Europe/Madrid',
        weekday: 'short',
        hour: '2-digit',
        hourCycle: 'h23',
      }),
    [language],
  );
  const bestHourFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        timeZone: 'Europe/Madrid',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [language],
  );

  function toggle(id: string) {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id);
      return current.length < 4 ? [...current, id] : current;
    });
  }

  return {
    catalog,
    comparison,
    showingResults: submitted.length > 0,
    search,
    setSearch,
    selected,
    points,
    toggle,
    compare: () => {
      if (selected.length >= 2) setSubmitted(selected);
    },
    edit: () => setSubmitted([]),
    formatBestHour: (hour: string) =>
      t('comparison.hourWithUnit', { time: bestHourFormat.format(new Date(hour)) }),
    formatTableHour: (hour: string) =>
      t('comparison.hourWithUnit', {
        time: hourFormat.format(new Date(hour)).replace(/\s*h$/i, ''),
      }),
  };
}
