import { defaultNight, upcomingNight } from '@talaia/shared';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';

import { ApiError } from '@/core/api/httpClient';
import { useOriginField } from '@/features/explore/useOriginField';
import { useVisibilityQuery } from '@/features/map/visibilityRepository';

import { useConstellationsQuery } from './constellationsRepository';

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const directions = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

export function useConstellationsViewModel() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [licenseOpen, setLicenseOpen] = useState(false);
  const [visibleNow, setVisibleNow] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { origin, place } = useOriginField();
  const language = i18n.resolvedLanguage ?? 'ca';
  const currentNight = defaultNight(new Date(now));
  const nextNight = upcomingNight(new Date(now));
  const current = useConstellationsQuery(place, language, currentNight);
  const next = useConstellationsQuery(
    currentNight === nextNight ? null : place,
    language,
    nextNight,
  );
  const query =
    currentNight === nextNight ||
    (!current.data && !(current.isError && next.data)) ||
    (current.data && now < Date.parse(current.data.foscor.fi))
      ? current
      : next;
  const outside = query.error instanceof ApiError && query.error.code === 'fora_de_catalunya';
  const visibility = useVisibilityQuery(place);
  const status =
    origin.state === 'loading' || (place && query.isPending)
      ? 'loading'
      : !place
        ? 'location'
        : query.isError
          ? 'error'
          : 'ready';
  return {
    sky: !place
      ? null
      : visibility.isError
        ? {
            status: 'error' as const,
            label: t('constellations.skyError'),
            retry: () => {
              void visibility.refetch();
            },
          }
        : !visibility.data
          ? { status: 'loading' as const, label: t('constellations.skyLoading') }
          : visibility.data.deDia
            ? null
            : {
                status: 'ready' as const,
                label: t('constellations.skyIndex', {
                  time: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(visibility.data.index.hora)),
                }),
                index: visibility.data.index,
              },
    skyRetry: t('constellations.retry'),
    illustrationSource: t('constellations.illustrationSource'),
    licenseOpen,
    toggleLicense: () => setLicenseOpen((open) => !open),
    licenseLabel: t(licenseOpen ? 'constellations.hideLicense' : 'constellations.showLicense'),
    title: t('constellations.title'),
    tonight: t('constellations.tonight'),
    placeName: place?.name,
    backLabel: t('constellations.back'),
    backDestination: t('constellations.backDestination'),
    back: () => router.back(),
    status,
    message:
      status === 'location'
        ? origin.label
        : outside
          ? t('map.spot.outside.title')
          : t('constellations.error'),
    hint: undefined,
    retryLabel: status === 'location' ? origin.hint : t('constellations.retry'),
    retry: outside
      ? undefined
      : status === 'location'
        ? origin.onPress
        : () => {
            void query.refetch();
          },
    empty: t(
      search.trim()
        ? 'constellations.noMatches'
        : visibleNow
          ? 'constellations.emptyNow'
          : 'constellations.empty',
    ),
    search,
    setSearch,
    searchOpen,
    toggleSearch: () => {
      if (searchOpen) setSearch('');
      setSearchOpen(!searchOpen);
    },
    searchLabel: t('constellations.search'),
    emptyHint: visibleNow && !search.trim() ? t('constellations.emptyNowHint') : undefined,
    closeSearchLabel: t('constellations.closeSearch'),
    visibleNow,
    toggleVisibleNow: () => {
      setNow(Date.now());
      setVisibleNow((value) => !value);
    },
    visibleNowLabel: t('constellations.visibleNow'),
    items: (query.data?.items ?? [])
      .filter(
        (item) =>
          (fold(item.name).includes(fold(search)) || fold(item.nomLlati).includes(fold(search))) &&
          (!visibleNow ||
            item.franges.some(
              (range) => Date.parse(range.des) <= now && now <= Date.parse(range.fins),
            )),
      )
      .map((item) => {
        const active = visibleNow
          ? item.franges.find(
              (range) => Date.parse(range.des) <= now && now <= Date.parse(range.fins),
            )
          : undefined;
        return {
          ...item,
          open: () =>
            router.push({ pathname: '/constellacions/[codi]', params: { codi: item.codi } }),
          interval: t('constellations.interval', {
            start: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(active?.des ?? item.visibleDes)),
            end: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(active?.fins ?? item.visibleFins)),
          }),
          maximum: t('constellations.maximum', {
            direction: t(
              `constellations.directions.${directions[Math.round((((item.azimut % 360) + 360) % 360) / 45) % 8] ?? 'n'}`,
            ),
            time: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
              hour: '2-digit',
              minute: '2-digit',
            }).format(new Date(item.horaMaxima)),
          }),
        };
      }),
  };
}
