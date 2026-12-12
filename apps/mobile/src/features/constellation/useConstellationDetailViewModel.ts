import { defaultNight, upcomingNight } from '@talaia/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import { openSky, skyParamsForConstellation } from '@/features/arView/skyRoute';
import {
  buildRecommendationsQuery,
  defaultSettings,
  recommendationsParams,
} from '@/features/explore/exploreModel';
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

/**
 * Les visibles de la nit que toca, amb el mateix criteri que la llista (#239): la nit en curs
 * mentre no s'acabi la foscor, i després la que ve.
 */
function useTonightVisible(place: { lat: number; lon: number } | undefined, now: number) {
  const currentNight = defaultNight(new Date(now));
  const nextNight = upcomingNight(new Date(now));
  const current = useVisibleConstellationsQuery(place, currentNight);
  const next = useVisibleConstellationsQuery(
    currentNight === nextNight ? undefined : place,
    nextNight,
  );
  return currentNight === nextNight ||
    (!current.data && !(current.isError && next.data)) ||
    (current.data && now < Date.parse(current.data.foscor.fi))
    ? current
    : next;
}

const isOutside = (error: unknown) =>
  error instanceof ApiError && error.code === 'fora_de_catalunya';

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
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const location = useCurrentPlaceQuery();
  const gps = location.data?.status === 'ready' ? location.data.place : undefined;
  const here = useTonightVisible(gps, now);
  // Sense permís, sense GPS o fora de Catalunya (422), des del centre de Catalunya: la fitxa no es
  // queda sense l'horari ni ofereix un reintent que no se'n sortiria.
  const outside = isOutside(here.error);
  const fromCentre = !location.isPending && (!gps || outside);
  const centre = useTonightVisible(fromCentre ? CATALONIA_CENTRE : undefined, now);
  const visible = fromCentre ? centre : here;
  const waiting = location.isPending || (gps !== undefined && here.isPending) || visible.isPending;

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
    back: { to: t('constellation.back'), fallback: '/constellacions' as const },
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

  const from = t(
    !fromCentre
      ? 'constellation.fromHere'
      : outside
        ? 'constellation.fromCataloniaOutside'
        : 'constellation.fromCatalonia',
  );
  let tonight: TonightSection;
  if (waiting) {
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
        when: `${capitalize(window)}.`,
        // L'azimut i l'alçada són els de l'hora del màxim: el text ho lliga a aquella hora.
        find: t('constellation.lookTowards', {
          time: highestTime,
          context: oneOClock(highestTime),
          direction: t(`point.direction${direction}`),
          altitude,
        }),
      };
    }
  }

  // «On veure-la» (TG-213): el rànquing per a aquesta constel·lació la mateixa nit que la fitxa, des
  // d'on és l'usuari. Sense la seva ubicació (la fitxa surt del centre de Catalunya) o si aquesta
  // nit no es veu, no hi ha cap lloc a recomanar.
  const night = visible.data?.nit;
  const whereToSee =
    tonight.status === 'visible' && !fromCentre && gps && night
      ? {
          label: t('constellation.whereToSee'),
          variant: 'primary' as const,
          // El codi va a `/recomanacions` (TG-212); el nom, a la capçalera i a l'enrere.
          onPress: () =>
            router.push({
              pathname: '/recomanacions',
              params: {
                ...recommendationsParams(
                  buildRecommendationsQuery('constellacions', {
                    ...defaultSettings(new Date(now)),
                    night,
                    origin: gps,
                  }),
                  gps.name || undefined,
                ),
                constellacio: constellation.codi,
                constellationName: constellation.nom,
              },
            }),
        }
      : null;
  // «Apunta al cel» (TG-247): la vista busca la constel·lació encara que aquesta nit no es vegi.
  const pointSky = {
    label: t('constellation.pointSky'),
    variant: 'secondary' as const,
    onPress: () => openSky(skyParamsForConstellation(constellation.codi)),
  };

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
    /** A sota, fora del scroll: el secundari a l'esquerra i el principal a la dreta. */
    actions: whereToSee ? [pointSky, whereToSee] : [pointSky],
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
