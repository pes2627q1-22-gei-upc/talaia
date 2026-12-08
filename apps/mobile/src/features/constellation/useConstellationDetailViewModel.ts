import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';

import { CATALONIA_CENTRE, directionFromAzimuth } from './constellationModel';
import { useConstellationQuery, useVisibleConstellationsQuery } from './constellationRepository';

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
/** «a la 01:13», però «a les 13:10» (com a la fitxa del fenomen). */
const oneOClock = (time: string) => (time.startsWith('01:') ? 'oneOClock' : undefined);

/** Obrir un enllaç extern no ha de fer petar la fitxa si el mòbil no té navegador. */
const openLink = (url: string) => {
  Linking.openURL(url).catch(() => undefined);
};

/** Quan i com trobar-la aquesta nit: la part de la fitxa que depèn d'on és l'usuari. */
export type TonightSection =
  | { status: 'loading' }
  | { status: 'error'; message: string; retryLabel: string; retry: () => void }
  | { status: 'hidden'; from: string; visibility: string; message: string }
  | {
      status: 'visible';
      from: string;
      visibility: string;
      /** «Sud · 54°», a la cantonada del cel. */
      compass: string;
      when: string;
      find: string;
    };

/** Fitxa d'una constel·lació (HU33, TG-211): el mite i quan es veu millor aquesta nit. */
export function useConstellationDetailViewModel(code: string) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'ca';
  const query = useConstellationQuery(code, language);
  const location = useCurrentPlaceQuery();
  const located = location.data?.status === 'ready';
  // Sense permís o sense GPS, des del centre de Catalunya: la fitxa no es queda sense l'horari.
  const place = location.isPending
    ? undefined
    : location.data?.status === 'ready'
      ? location.data.place
      : CATALONIA_CENTRE;
  const visible = useVisibleConstellationsQuery(place);

  const clock = useMemo(
    () =>
      new Intl.DateTimeFormat(language, {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [language],
  );
  const time = (iso: string) => clock.format(new Date(iso));

  const common = {
    back: { to: t('constellation.back'), fallback: '/' as const },
  };
  const constellation = query.data;
  if (!constellation) {
    if (query.isPending)
      return { ...common, title: t('constellation.title'), status: 'loading' as const };
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return {
      ...common,
      title: t('constellation.title'),
      status: notFound ? ('notFound' as const) : ('error' as const),
      errorTitle: t(notFound ? 'constellation.notFoundTitle' : 'constellation.errorTitle'),
      errorMessage: t(notFound ? 'constellation.notFoundMessage' : 'constellation.errorMessage'),
      retryLabel: t('constellation.retry'),
      retry: () => {
        void query.refetch();
      },
    };
  }

  const from = t(located ? 'constellation.fromHere' : 'constellation.fromCatalonia');
  let tonight: TonightSection;
  if (!place || visible.isPending) {
    tonight = { status: 'loading' };
  } else if (!visible.data) {
    tonight = {
      status: 'error',
      message: t('constellation.tonightError'),
      retryLabel: t('constellation.retry'),
      retry: () => {
        void visible.refetch();
      },
    };
  } else {
    const found = visible.data.constellacions.find((item) => item.codi === code);
    if (!found) {
      tonight = {
        status: 'hidden',
        from,
        visibility: t('constellation.notVisibleTonight'),
        message: t('constellation.notVisible'),
      };
    } else {
      const highestTime = time(found.horaMaxima);
      const ranges = found.franges.map(({ des, fins }) => {
        const start = time(des);
        const end = time(fins);
        return `${t('event.fromTime', { time: start, context: oneOClock(start) })} ${t('event.toTime', { time: end, context: oneOClock(end) })}`;
      });
      const window =
        ranges.length > 1
          ? `${ranges.slice(0, -1).join(', ')} ${t('point.listAnd')} ${ranges.at(-1)}`
          : (ranges[0] ?? '');
      const direction = directionFromAzimuth(found.azimut);
      const altitude = Math.round(found.alcadaMaxima);
      tonight = {
        status: 'visible',
        from,
        visibility: t('constellation.visibleTonight'),
        compass: `${t(`constellation.compass${direction}`)} · ${altitude}°`,
        when: `${capitalize(window)}. ${t('constellation.highestSentence', {
          time: highestTime,
          context: oneOClock(highestTime),
        })}`,
        find: t('constellation.lookTowards', {
          direction: t(`point.direction${direction}`),
          altitude,
        }),
      };
    }
  }

  const { font } = constellation;
  return {
    ...common,
    status: 'ok' as const,
    title: t('constellation.title'),
    name: constellation.nom,
    skySeed: constellation.codi,
    whenTitle: t('constellation.whenTitle'),
    findTitle: t('constellation.findTitle'),
    tonight,
    mythTitle: t('constellation.myth'),
    myth: constellation.descripcio ?? t('constellation.noMyth'),
    source: font
      ? {
          text: t('constellation.source', {
            title: font.titol,
            author: font.autoria,
            changes: font.canvis,
          }),
          openSource: { label: t('constellation.openSource'), onPress: () => openLink(font.url) },
          openLicence: {
            label: t('constellation.licence', { licence: font.llicencia }),
            onPress: () => openLink(font.urlLlicencia),
          },
        }
      : null,
  };
}
