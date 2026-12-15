import type { Esdeveniment, ObjectiuObservacio } from '@talaia/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { useAuthViewModel } from '../auth/useAuthViewModel';
import { cataloniaDate } from '../calendar/calendarModel';
import { useUpcomingEventsQuery } from '../calendar/calendarRepository';
import { eventAppearance, eventTypeLabelKey } from '../calendar/phenomenonAppearance';
import { useFavoritesQuery } from '../point/favoritesRepository';
import { formatTravel, localTime } from '../recommendations/recommendationsModel';
import { useRecommendationsQuery } from '../recommendations/recommendationsRepository';

import {
  buildRecommendationsQuery,
  defaultGoal,
  defaultSettings,
  nightOf,
  recommendationsParams,
  roundCoord,
  nextEclipse,
  SEARCH_GOALS,
  type SearchSettings,
  weekEvents,
} from './exploreModel';
import { useInterestsQuery } from './interestsRepository';
import { useAdjustSearch } from './useAdjustSearch';
import { useOriginField } from './useOriginField';

/** «Llocs» de «Què vols veure?»: com a molt tres favorits. */
const MAX_PLACES = 3;
/** Fenòmens de la setmana a «Què vols veure?». */
const ASK_WEEK_ROWS = 3;
const HOUR_MS = 60 * 60 * 1000;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Explora (redisseny, pantalla 05A): una sola pregunta, «Què vols veure?» (06), el millor lloc
 * d'aquesta nit i el que passa aquesta setmana. Els valors de la cerca es canvien a «Ajusta la
 * cerca» (07B).
 */
export function useExploreViewModel() {
  const { t } = useTranslation();
  const router = useRouter();
  const [now, setNow] = useState(() => new Date());
  const today = cataloniaDate(now.toISOString());
  const [askOpen, setAskOpen] = useState(false);
  // Els valors de les cerques que es fan des d'aquí: els de sempre fins que es canvien a 07B.
  const [settings, setSettings] = useState<SearchSettings>(() => defaultSettings(now));

  const { origin, place, refetch } = useOriginField();
  const placeReady = place !== null;
  const interests = useInterestsQuery().data ?? [];
  const goal = defaultGoal(interests);
  const { user } = useAuthViewModel();
  const favorites = useFavoritesQuery(user !== null);

  // La pestanya es queda muntada hores: en tornar a l'app, «aquesta nit» es recalcula, i si faltava
  // la ubicació (permís, GPS) es torna a provar.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setNow(new Date());
      if (!placeReady) void refetch();
    });
    return () => subscription.remove();
  }, [placeReady, refetch]);

  const showResults = (
    objectiu: Parameters<typeof buildRecommendationsQuery>[0],
    values: SearchSettings,
    from = place,
  ) => {
    if (!from) return;
    // La pestanya pot passar hores en segon pla: una nit que ja ha passat torna a ser aquesta nit,
    // com fa «Ajusta la cerca» (si no, l'API respondria `franja_passada`).
    const tonight = nightOf(new Date());
    const night = values.night < tonight ? tonight : values.night;
    const query = buildRecommendationsQuery(objectiu, { ...values, night, origin: from });
    router.push({
      pathname: '/recomanacions',
      params: recommendationsParams(query, from.name || undefined),
    });
  };

  const adjust = useAdjustSearch(settings, (values, from) => {
    setSettings(values);
    // Sense ubicació no es pot buscar: el full es queda obert amb la fila «D'on surts».
    if (!(from ?? place)) return false;
    showResults(goal, values, from ?? place);
    return true;
  });

  // «Aquesta nit, a prop teu»: la consulta per defecte, sense res del que s'hagi canviat a 07B.
  const tonightQuery = place
    ? buildRecommendationsQuery(goal, { ...defaultSettings(now), origin: place })
    : null;
  const tonight = useRecommendationsQuery(tonightQuery);
  const best = tonight.data?.punts[0];
  const tonightCard = (() => {
    if (!place) {
      if (origin.state === 'loading') return { state: 'loading' as const };
      return {
        state: 'noOrigin' as const,
        label: t('explore.noOrigin'),
        onPress: adjust.open,
      };
    }
    if (tonight.isPending || (tonight.isError && tonight.isFetching))
      return { state: 'loading' as const };
    if (tonight.isError)
      return {
        state: 'error' as const,
        title: t('recommendations.error'),
        retryLabel: t('map.retry'),
        onRetry: () => void tonight.refetch(),
      };
    if (!best)
      return {
        state: 'empty' as const,
        title: t('recommendations.empty', { travel: formatTravel(t, defaultSettings(now).travel) }),
      };
    const hour = best.millorHora ? localTime(best.millorHora.hora) : null;
    const travel = t('recommendations.byCar', { travel: formatTravel(t, best.tempsEstimat) });
    return {
      state: 'ready' as const,
      name: best.nom,
      detail: [best.municipi, travel].filter(Boolean).join(' · '),
      index: best.millorHora,
      bestMoment: hour ? t('explore.bestMoment', { hour }) : t('recommendations.noIndex'),
      openLabel: t('explore.openPoint'),
      onOpen: () => {
        const start = best.millorHora?.hora;
        router.push({
          pathname: '/punt/[id]',
          params: {
            id: best.id,
            des: 'explora',
            data: tonight.data?.data ?? '',
            // La millor hora de l'índex: el context que la fitxa farà servir (TG-315).
            ...(start
              ? { inici: start, fi: new Date(Date.parse(start) + HOUR_MS).toISOString() }
              : {}),
          },
        });
      },
    };
  })();

  // Els mateixos pròxims fenòmens que el Calendari: si aquesta setmana no n'hi ha cap, surt el pròxim.
  const events = useUpcomingEventsQuery(today);
  const week = weekEvents(events.data?.data ?? [], interests, today, now.getTime());
  const eclipse = nextEclipse(events.data?.data ?? [], now.getTime());
  const openEvent = (event: Esdeveniment, when: string) => {
    if (!place) {
      origin.onPress?.();
      return;
    }
    router.push({
      pathname: '/recomanacions',
      params: {
        esdevenimentId: event.id,
        eventName: event.nom,
        eventWhen: when,
        lat: String(roundCoord(place.lat)),
        lon: String(roundCoord(place.lon)),
        ...(place.name ? { lloc: place.name } : {}),
      },
    });
  };
  const weekItems = week.map((event) => {
    const when = adjust.dateLabel(cataloniaDate(event.maxim ?? event.inici));
    const type = capitalize(t(`calendar.types.${eventTypeLabelKey(event.tipus)}`));
    return {
      id: event.id,
      name: event.nom,
      when,
      detail: `${type} · ${when}`,
      icon: eventAppearance(event).icon,
      onPress: () => {
        // Sense origen, el full es queda obert: a dalt diu d'on surts i com donar-ho.
        if (place) setAskOpen(false);
        openEvent(event, when);
      },
    };
  });

  const goals: { id: ObjectiuObservacio; label: string; onPress: () => void }[] = SEARCH_GOALS.map(
    (id) => ({
      id,
      label: t(`explore.goals.${id}`),
      onPress: () => {
        if (!place) {
          origin.onPress?.();
          return;
        }
        setAskOpen(false);
        showResults(id, settings);
      },
    }),
  );
  // L'eclipsi es busca amb el pròxim del calendari i la seva finestra, com un fenomen (TG-341).
  if (eclipse) {
    goals.push({
      id: 'eclipsi',
      label: t('explore.goals.eclipsi'),
      onPress: () => {
        if (place) setAskOpen(false);
        openEvent(eclipse, adjust.dateLabel(cataloniaDate(eclipse.maxim ?? eclipse.inici)));
      },
    });
  }

  return {
    title: t('explore.title'),
    subtitle: t('explore.subtitle'),
    // Les alertes, a un toc des de la capçalera (afegit de l'equip a la TG-316, 07/12).
    alerts: { label: t('explore.alerts'), onPress: () => router.push('/alertes') },
    ask: {
      label: t('explore.ask'),
      onPress: () => setAskOpen(true),
      // Exemples del que s'hi pot triar, perquè es llegeixi com un cercador (redisseny, proposta A).
      hint: (['cel_estrellat', 'pluja_estels', 'via_lactia'] as const)
        .map((id) => t(`explore.goals.${id}`))
        .join(', '),
      // La nit i la distància van a part, sota el cercador: dins, semblaven el botó (prova del 08/12).
      settings: {
        summary: adjust.summary,
        actionLabel: t('explore.adjust.short'),
        accessibilityLabel: `${t('explore.adjust.title')}: ${adjust.summary}`,
        onPress: adjust.open,
      },
    },
    tonight: { title: t('explore.tonightNear'), card: tonightCard },
    constellations: {
      label: t('explore.goals.constellacions'),
      hint: t('explore.constellationsHint'),
      onPress: () => router.push('/constellacions'),
    },
    week: {
      title: t('explore.thisWeek'),
      state:
        events.isPending || (events.isError && events.isFetching)
          ? ('loading' as const)
          : events.isError
            ? ('error' as const)
            : ('ready' as const),
      items: weekItems,
      // Els mateixos textos que el Calendari, d'on surten els fenòmens.
      errorLabel: t('calendar.error'),
      retryLabel: t('calendar.retry'),
      onRetry: () => void events.refetch(),
    },
    askSheet: {
      visible: askOpen,
      title: t('explore.ask'),
      closeLabel: t('explore.sheet.cancel'),
      cancelLabel: t('explore.sheet.cancel'),
      // Cada opció porta directament als resultats o a la fitxa: no es tria per buscar després.
      hint: t('explore.sheet.hint'),
      onClose: () => setAskOpen(false),
      // Sense ubicació no es pot buscar: la fila d'origen ho diu i hi dona permís o ho torna a provar.
      origin: place
        ? null
        : {
            title: t('explore.noOrigin'),
            label: origin.label,
            hint: origin.hint,
            loading: origin.state === 'loading',
            onPress: origin.onPress,
          },
      weekTitle: t('explore.thisWeek'),
      // Com al mockup 06, poques files: la graella d'objectius es veu sense desplaçar-se.
      week: weekItems.slice(0, ASK_WEEK_ROWS),
      goalsTitle: t('explore.sheet.goals'),
      goals,
      placesTitle: t('explore.sheet.places'),
      places: (favorites.data ?? []).slice(0, MAX_PLACES).map((point) => ({
        id: point.id,
        name: point.nom,
        detail: point.municipi,
        onPress: () => {
          setAskOpen(false);
          router.push({ pathname: '/punt/[id]', params: { id: point.id, des: 'explora' } });
        },
      })),
    },
    adjust,
  };
}

export type ExploreViewModel = ReturnType<typeof useExploreViewModel>;
