import { useRouter } from 'expo-router';
import { Alert, Linking, Platform } from 'react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DireccioHoritzo, IndexHora } from '@talaia/shared';
import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/core/api/httpClient';
import { originBack, type OriginKey } from '@/core/navigation/origin';
import { eventAppearance } from '@/features/calendar/phenomenonAppearance';
import { useEventQuery } from '@/features/event/eventRepository';
import {
  addDays,
  CALENDAR_DAYS,
  isNightDate,
  nightOf,
  shortNight,
} from '@/features/explore/exploreModel';
import { useCurrentPlaceQuery } from '@/features/explore/locationRepository';
import { useMonthCalendarLabels } from '@/features/explore/useMonthCalendarLabels';
import { nightStyle } from '@/features/map/style/nightStyle';
import { eventFitsDay } from '@/features/plans/planModel';

import { directionsUrl, twoDigitHours } from './pointModel';
import {
  fetchPointRoutes,
  pointKeys,
  usePointBreakdownQuery,
  usePointDetailQuery,
  usePointRoutesQuery,
} from './pointRepository';
import { skyDarknessBand } from './skyDarkness';

/** «a la 01:00», però «a les 23:00» (com a la fitxa de l'esdeveniment). */
const oneOClock = (time: string) => (time.startsWith('01:') ? 'oneOClock' : undefined);
/** Per saber si l'índex de la targeta és el de l'hora en curs. */
const HOUR_MS = 60 * 60 * 1000;

type Level = 'tap' | 'jus' | 'ras';
const factorLevel = (value: number): Level => (value < 40 ? 'tap' : value < 70 ? 'jus' : 'ras');
/**
 * La humitat va de 70 a 100 (el factor no baixa de 0,7): amb les franges dels altres factors
 * sortiria sempre en verd, fins i tot quan treu un 30 % a l'índex. Té les seves: 100 no resta res.
 */
const humidityLevel = (value: number): Level =>
  value === 100 ? 'ras' : value >= 85 ? 'jus' : 'tap';

/**
 * Els factors de l'índex (ADR-0018, v1; ADR-0038, v2), en l'ordre del mockup 05. La humitat només
 * hi és a la v2, i el Sol, al final.
 */
const FACTORS = [
  { key: 'nuvols', icon: 'cloud', label: 'clouds' },
  { key: 'foscor', icon: 'sparkle', label: 'darkness' },
  { key: 'lluna', icon: 'moon', label: 'moon' },
  { key: 'humitat', icon: 'drop', label: 'humidity' },
  { key: 'sol', icon: 'sun', label: 'sun' },
] as const;

/** El que porta la ruta de la fitxa: d'on s'obre, i el fenomen i la nit que es miraven (TG-315). */
export type PointContext = {
  /** `des`: l'enrere ho diu i la barra marca aquella pestanya (ADR-0043). */
  origin?: OriginKey;
  /** `esdevenimentId`: el fenomen que es mirava. */
  eventId?: string;
  /** `data`: la nit (`YYYY-MM-DD`, el dia del vespre). Sense, aquesta nit. */
  night?: string;
};

export function usePointDetailViewModel(
  pointId: string,
  { origin: from = 'explora', eventId: initialEventId, night: initialNight }: PointContext = {},
) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentHour = useCurrentHour();
  const calendarLabels = useMonthCalendarLabels();
  const query = usePointDetailQuery(pointId);
  // El context viatja (ADR-0043): la fitxa calcula amb la nit d'on ve, i «Canvia» en tria una altra.
  const tonight = nightOf(new Date());
  const [chosenNight, setChosenNight] = useState<string>();
  // Una nit passada (els resultats oberts fins al matí) es torna aquesta nit.
  const routeNight = isNightDate(initialNight) && initialNight > tonight ? initialNight : tonight;
  const night = chosenNight ?? routeNight;
  const otherNight = night !== tonight;
  const [nightSheetVisible, setNightSheetVisible] = useState(false);
  const [eventId, setEventId] = useState(initialEventId?.trim() || undefined);
  const event = useEventQuery(eventId ?? '', i18n.resolvedLanguage ?? 'ca', !!eventId).data;
  const breakdown = usePointBreakdownQuery(pointId, night);
  const currentPlace = useCurrentPlaceQuery(false);
  const origin = currentPlace.data?.status === 'ready' ? currentPlace.data.place : undefined;
  const [routeDeparture, setRouteDeparture] = useState<string | undefined>();
  const routes = usePointRoutesQuery(pointId, query.data ? origin : undefined, routeDeparture);
  const [routeOptionsVisible, setRouteOptionsVisible] = useState(false);
  const [openingDirections, setOpeningDirections] = useState(false);
  const [routeRequested, setRouteRequested] = useState(false);
  const previousDeparture = useRef(routeDeparture);
  useEffect(() => {
    if (previousDeparture.current !== routeDeparture) {
      previousDeparture.current = routeDeparture;
      if (routeRequested && routeOptionsVisible) void routes.refetch();
    }
  }, [routeDeparture, routeOptionsVisible, routeRequested, routes]);
  const point = query.data;
  const invalidId = !pointId.trim();
  const notFound =
    invalidId || (query.error instanceof ApiError && [400, 404].includes(query.error.status));
  const status = point ? 'ok' : query.isFetching ? 'loading' : notFound ? 'notFound' : 'error';
  const locale = i18n.resolvedLanguage ?? 'ca';
  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Madrid',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  const hourFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  const clockFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  // Desglossament d'aquesta nit (HU04, mockup 05): només les hores de nit, és a dir, les que el
  // Sol no anul·la; cada hora porta els seus factors tal com els dona l'API, de 0 a 100.
  const hours = useMemo(() => {
    const factorRows = (entry: IndexHora) =>
      FACTORS.flatMap(({ key, icon, label }) => {
        const raw = entry.factors[key];
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return [];
        const value = Math.round(Math.min(1, Math.max(0, raw)) * 100);
        // El Sol només s'explica quan resta: al crepuscle.
        if (key === 'sol' && value === 100) return [];
        const level = key === 'humitat' ? humidityLevel(value) : factorLevel(value);
        const hint =
          key === 'foscor' && entry.foscorEstimada
            ? t('point.darknessEstimated')
            : key === 'sol'
              ? t('point.factorHints.sol')
              : key === 'lluna' && value === 100
                ? t('point.factorHints.lluna.none')
                : key === 'humitat'
                  ? t(
                      value === 100
                        ? 'point.factorHints.humitat.none'
                        : 'point.factorHints.humitat.some',
                    )
                  : t(`point.factorHints.${key}.${level}`);
        // La cita de l'SMC és una condició d'ús de la XEMA (ADR-0025): va a part de la pista, que
        // continua dient si la humitat resta o no.
        const note =
          key === 'humitat' && entry.humitatCorregida ? t('point.humidityCorrected') : undefined;
        return [{ key, icon, label: t(`point.${label}`), hint, note, value, level }];
      });
    return [...(breakdown.data?.hores ?? [])]
      .filter((entry) => Number.isFinite(Date.parse(entry.hora)) && entry.factors?.sol > 0)
      .sort((a, b) => Date.parse(a.hora) - Date.parse(b.hora))
      .map((entry) => ({
        id: entry.hora,
        label: twoDigitHours(hourFormatter.format(new Date(entry.hora))),
        time: twoDigitHours(clockFormatter.format(new Date(entry.hora))),
        date: dateTimeFormatter.format(new Date(entry.hora)),
        value: Math.round(Math.min(100, Math.max(0, entry.valor))),
        level: entry.franja,
        factors: factorRows(entry),
        // Explica el número de la barra triada (troballa 9 de TG-264).
        factorsTitle: (() => {
          const time = twoDigitHours(clockFormatter.format(new Date(entry.hora)));
          return t('point.factorsAt', {
            time,
            value: Math.round(Math.min(100, Math.max(0, entry.valor))),
            context: oneOClock(time),
          });
        })(),
        accessibilityLabel: t('point.hourA11y', {
          time: dateTimeFormatter.format(new Date(entry.hora)),
          value: Math.round(Math.min(100, Math.max(0, entry.valor))),
          level: t(`index.level.${entry.franja}`),
        }),
      }));
  }, [breakdown.data?.hores, clockFormatter, dateTimeFormatter, hourFormatter, t]);
  const bestPeriod = useMemo(() => {
    const best = hours.reduce<(typeof hours)[number] | undefined>(
      (current, hour) => (!current || hour.value > current.value ? hour : current),
      undefined,
    );
    return best && best.level !== 'tap'
      ? (() => {
          const bestIndex = hours.findIndex((hour) => hour.id === best.id);
          let first = bestIndex;
          let last = bestIndex;
          while (
            first > 0 &&
            hours[first - 1]?.level === best.level &&
            Date.parse(hours[first]!.id) - Date.parse(hours[first - 1]!.id) <= 90 * 60 * 1000
          ) {
            first -= 1;
          }
          while (
            last < hours.length - 1 &&
            hours[last + 1]?.level === best.level &&
            Date.parse(hours[last + 1]!.id) - Date.parse(hours[last]!.id) <= 90 * 60 * 1000
          ) {
            last += 1;
          }
          const finalTimestamp = Date.parse(hours[last]!.id);
          const previousTimestamp = last > first ? Date.parse(hours[last - 1]!.id) : undefined;
          const duration = previousTimestamp ? finalTimestamp - previousTimestamp : 60 * 60 * 1000;
          const formatTime = (timestamp: number) =>
            twoDigitHours(clockFormatter.format(new Date(timestamp)));
          return {
            // L'inici i el final en ISO, perquè «Crea un pla» proposi la franja.
            start: hours[first]!.id,
            end: new Date(finalTimestamp + duration).toISOString(),
            value: best.value,
            from: formatTime(Date.parse(hours[first]!.id)),
            to: formatTime(finalTimestamp + duration),
            hourIds: new Set(hours.slice(first, last + 1).map((hour) => hour.id)),
          };
        })()
      : undefined;
  }, [hours, clockFormatter]);
  const indexTime = point?.indexActual?.hora;
  const indexTimestamp = indexTime ? Date.parse(indexTime) : Number.NaN;
  const indexIsNow = Math.floor(indexTimestamp / HOUR_MS) === currentHour;
  // L'hora de l'índex de dalt, si és de nit (de dia no surt a la gràfica).
  const indexHourId = hours.find(
    (hour) => Math.floor(Date.parse(hour.id) / HOUR_MS) === Math.floor(indexTimestamp / HOUR_MS),
  )?.id;
  // La millor hora de la nit (la primera si n'hi ha d'empatades).
  const bestHourId = hours.reduce<(typeof hours)[number] | undefined>(
    (best, hour) => (!best || hour.value > best.value ? hour : best),
    undefined,
  )?.id;
  const displayHours = useMemo(
    () =>
      hours.map((hour) => ({
        ...hour,
        // Diu de quina hora és la puntuació de sota quan és la d'ara o la millor, perquè no es
        // confongui amb la de dalt (troballa 21 de les proves del Sprint 2, TG-298).
        tag:
          indexIsNow && hour.id === indexHourId
            ? t('point.hourNow', { time: hour.time })
            : hour.id === bestHourId
              ? t('point.bestOfNight', { time: hour.time })
              : undefined,
        isBest: bestPeriod?.hourIds.has(hour.id) ?? false,
        accessibilityLabel: bestPeriod?.hourIds.has(hour.id)
          ? t('point.bestHourWithStatusA11y', { label: hour.accessibilityLabel })
          : hour.accessibilityLabel,
      })),
    [hours, bestPeriod, indexIsNow, indexHourId, bestHourId, t],
  );
  // El valor és el màxim de la franja, no de totes les hores: el text ho diu així (TG-264).
  const bestWindow = bestPeriod
    ? { value: bestPeriod.value, from: bestPeriod.from, to: bestPeriod.to }
    : undefined;
  // Per defecte, la de l'índex de dalt, perquè les dues xifres coincideixin; de dia, la millor.
  const defaultHourId = indexHourId ?? bestHourId;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const routeAlternatives = routes.data?.estat === 'disponible' ? routes.data.alternatives : [];
  const openMaps = () => {
    if (!point) return;
    if (routeOptionsVisible) setRouteOptionsVisible(false);
    void Linking.openURL(directionsUrl(point.lat, point.lon, Platform.OS)).catch(() =>
      Alert.alert(t('point.mapsErrorTitle'), t('point.mapsErrorMessage')),
    );
  };
  const openDirections = async () => {
    if (!point || openingDirections) return;
    setOpeningDirections(true);
    try {
      const location = (await currentPlace.refetch()).data;
      if (location?.status !== 'ready') {
        openMaps();
        return;
      }
      const place = location.place;
      const result = await queryClient.fetchQuery({
        queryKey: pointKeys.routes(pointId, place.lat, place.lon, routeDeparture),
        queryFn: ({ signal }) => fetchPointRoutes(pointId, place, routeDeparture, signal),
        staleTime: 0,
        retry: (count, error) => error instanceof ApiError && error.status === 429 && count < 1,
        retryDelay: 5_000,
      });
      if (result.estat === 'disponible' && result.alternatives.length > 0) {
        setRouteRequested(true);
        setRouteOptionsVisible(true);
      } else {
        openMaps();
      }
    } catch {
      openMaps();
    } finally {
      setOpeningDirections(false);
    }
  };
  const changeRouteDeparture = (departure?: string) => {
    setRouteDeparture(departure);
  };
  const altitude =
    point?.altitud == null
      ? t('point.unavailable')
      : t('point.metres', { value: number.format(point.altitud) });
  const directionLabels: Record<DireccioHoritzo, string> = {
    N: t('point.directionN'),
    NE: t('point.directionNE'),
    E: t('point.directionE'),
    SE: t('point.directionSE'),
    S: t('point.directionS'),
    SW: t('point.directionSW'),
    W: t('point.directionW'),
    NW: t('point.directionNW'),
  };
  const horizonDirections = point?.horitzoObert?.map((direction) => {
    return directionLabels[direction];
  });
  const horizonList = horizonDirections?.length
    ? horizonDirections.length === 1
      ? horizonDirections[0]
      : `${horizonDirections.slice(0, -1).join(', ')} ${t('point.listAnd')} ${horizonDirections.at(-1)}`
    : undefined;
  // «d'ara» només si l'índex és de l'hora en curs. Si un refresc falla, o encara no ha arribat el de
  // l'hora nova (al minut 5), la fitxa conserva l'índex antic i en diu el dia i l'hora.
  const currentLabel = !Number.isFinite(indexTimestamp)
    ? t('point.currentIndex')
    : indexIsNow
      ? t('point.indexNow', { time: twoDigitHours(clockFormatter.format(indexTimestamp)) })
      : t('point.indexAt', { time: twoDigitHours(dateTimeFormatter.format(indexTimestamp)) });
  // De dia, el Sol anul·la l'índex (ADR-0018): no és que estigui tapat, és que no és de nit.
  const daytime = !otherNight && point?.indexActual?.factors.sol === 0;
  // Una altra nit no ensenya mai l'índex d'ara (TG-295): la targeta en dona la millor hora.
  const nightBest = otherNight
    ? breakdown.data?.hores.find((entry) => entry.hora === bestHourId)
    : undefined;
  const unavailable = otherNight && breakdown.isSuccess && hours.length === 0;
  const nightLabel = shortNight(t, night);
  const contextLabel = event
    ? t('point.context.event', { event: event.nom, date: nightLabel })
    : t('point.context.night', { date: nightLabel });
  const chooseNight = (date: string) => {
    setChosenNight(date);
    // Un fenomen que no toca la nit nova es treu, com al pla.
    if (event && !eventFitsDay(event, date)) setEventId(undefined);
    setNightSheetVisible(false);
  };
  return {
    status,
    title: point?.nom ?? t('point.title'),
    municipality: point?.municipi,
    coordinates: point ? { lat: point.lat, lon: point.lon } : undefined,
    mapLabel: t('point.mapA11y', { name: point?.nom }),
    mapCreditsLabel: t('point.mapCredits'),
    back: originBack(from, t),
    mapStyle: nightStyle,
    mapUnavailable: t('point.mapUnavailable'),
    daytime,
    unavailable,
    indexLoading: otherNight && breakdown.isPending,
    currentIndex: otherNight ? (nightBest ?? null) : daytime ? null : (point?.indexActual ?? null),
    currentLevel: otherNight
      ? nightBest && t(`index.level.${nightBest.franja}`)
      : daytime
        ? t('point.daytime')
        : point?.indexActual
          ? t(`index.level.${point.indexActual.franja}`)
          : undefined,
    currentLabel: unavailable
      ? t('point.checkLater')
      : otherNight
        ? nightBest
          ? t('point.indexAt', {
              time: twoDigitHours(dateTimeFormatter.format(Date.parse(nightBest.hora))),
            })
          : undefined
        : daytime
          ? t('point.daytimeHint')
          : currentLabel,
    noIndex: t('point.noIndex'),
    bestWindow,
    bestWindowKey: otherNight ? ('point.bestHourNight' as const) : ('point.bestHour' as const),
    /** La càpsula de sota el títol (pantalla 11): el fenomen i la nit, i «Canvia». */
    context: {
      icon: event ? eventAppearance(event).icon : null,
      label: contextLabel,
      changeLabel: t('point.context.change'),
      accessibilityLabel: t('point.context.a11y', { label: contextLabel }),
      onPress: () => setNightSheetVisible(true),
    },
    nightSheet: {
      visible: nightSheetVisible,
      title: t('explore.calendar.title'),
      closeLabel: t('explore.calendar.close'),
      onClose: () => setNightSheetVisible(false),
      value: night,
      today: tonight,
      min: tonight,
      max: addDays(tonight, CALENDAR_DAYS),
      ...calendarLabels,
      onChange: chooseNight,
    },
    altitude,
    altitudeTag: t('point.altitudeTag', { value: altitude }),
    routeAlternatives,
    routeDeparture,
    setRouteDeparture: changeRouteDeparture,
    routesLoading: routes.isFetching,
    routesError: routes.isError,
    routeOptionsVisible,
    closeRouteOptions: () => setRouteOptionsVisible(false),
    openingDirections,
    openMaps,
    skyDarkness:
      point?.sqm == null || !Number.isFinite(point.sqm)
        ? undefined
        : t('point.sqmValue', {
            value: point.sqm.toLocaleString(locale, { maximumFractionDigits: 2 }),
          }),
    skyDarknessLabel: t('point.sqmLabel'),
    skyDarknessQuality:
      point?.sqm == null || !Number.isFinite(point.sqm)
        ? undefined
        : t(`point.sqmQuality.${skyDarknessBand(point.sqm)}`),
    skyDarknessHint: t('point.sqmHint'),
    pointInfoLabel: t('point.info'),
    horizonLabel: t('point.openHorizon'),
    horizon: horizonList ? t('point.openHorizonValue', { directions: horizonList }) : undefined,
    descriptionLabel: t('point.description'),
    description: point?.descripcio?.trim(),
    accessibilityLabel: t('point.accessibility'),
    accessibility: point?.accessibilitat?.trim(),
    directionsLabel: t('point.directions'),
    createPlanLabel: t('point.planNight'),
    observationLabel: t('observation.open'),
    openObservation: () =>
      router.push({ pathname: '/observacio', params: { puntId: pointId, nom: point?.nom ?? '' } }),
    openDirections,
    // El pla surt amb la nit i el fenomen de la fitxa, i la millor franja si n'hi ha (TG-157, TG-315).
    createPlan: () =>
      router.push({
        pathname: '/pla/nou',
        params: {
          puntId: pointId,
          data: night,
          ...(eventId ? { esdevenimentId: eventId } : {}),
          ...(bestPeriod ? { inici: bestPeriod.start, fi: bestPeriod.end } : {}),
        },
      }),
    hoursLabel: otherNight ? t('point.nightOf', { date: nightLabel }) : t('point.tonight'),
    // Què vol dir l'índex i que les hores es poden tocar (troballes 4 i 8 de TG-264).
    indexExplanation: t('point.indexExplanation'),
    hoursTapHint: t('point.hoursTapHint'),
    hourA11yHint: t('point.hourA11yHint'),
    timezoneLabel: t('point.timezone'),
    noHours: t('point.noHours'),
    hours: displayHours,
    defaultHourId,
    hoursLoading: breakdown.isPending,
    hoursError: breakdown.isError && !breakdown.data ? t('point.hoursError') : undefined,
    errorTitle: notFound ? t('point.notFoundTitle') : t('point.errorTitle'),
    errorMessage: notFound ? t('point.notFoundMessage') : t('point.errorMessage'),
    staleMessage: point && query.isError ? t('point.refreshError') : undefined,
    retryLabel: t('point.retry'),
    refreshing: query.isFetching,
    retry: () => {
      if (invalidId) return;
      void query.refetch();
      void breakdown.refetch();
    },
  };
}

/** L'hora en curs (hores des de 1970), que canvia sola en començar cada hora. */
function useCurrentHour() {
  const [hour, setHour] = useState(() => Math.floor(Date.now() / HOUR_MS));
  useEffect(() => {
    const timer = setTimeout(
      () => setHour(Math.floor(Date.now() / HOUR_MS)),
      (hour + 1) * HOUR_MS - Date.now(),
    );
    return () => clearTimeout(timer);
  }, [hour]);
  return hour;
}
