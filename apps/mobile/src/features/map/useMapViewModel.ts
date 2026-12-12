import { OBJECTIUS_INDEX, type ObjectiuIndex } from '@talaia/shared';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, AppState, Linking, Platform } from 'react-native';
import { useTheme } from '@/core/theme/theme';
import { svgIcon } from '@/shared/ui/svgIcon';

import { foldSearch } from '@/shared/utils/foldSearch';

import { useAuthState } from '../auth/AuthProvider';
import { roundCoord } from '../explore/exploreModel';
import { askForLocation, useCurrentPlaceQuery } from '../explore/locationRepository';
import { useMapHint } from '../onboarding/useMapHint';
import { proposalConfirmation } from '../proposals/proposalConfirmation';
import {
  type NearbyOrigin,
  parseQuery,
  type RecommendationParams,
} from '../recommendations/recommendationsModel';
import { useRecommendationsViewModel } from '../recommendations/useRecommendationsViewModel';
import { useFavoritesQuery } from '../point/favoritesRepository';
import { useViewpointsQuery } from '../viewpoints/viewpointsRepository';

import type { MapCamera } from './NightMap';
import { useMapPointsQuery } from './mapRepository';
import type { PersonalMarkers } from './personalMarkers';
import { conditionsBand, EMPTY_MAP_POINTS, type MapPoints } from './pointMarkers';
import { pointConditions } from './pointConditions';
import { useDeviceHeading } from './useDeviceHeading';
import { useMapSpot } from './useMapSpot';
import { nightStyle } from './style/nightStyle';
import { openViewpoint } from './openViewpoint';

/**
 * Vista inicial i límits. Tota Catalunya amb la càmera inclinada perquè es vegi el relleu.
 * Les tessel·les de l'ICGC pesen molt a zoom baix (1,4 MB a z9): el mapa no s'allunya més enllà
 * de tot Catalunya. Els límits (`maxBounds`) han de ser més grans que tota la pantalla al zoom
 * mínim: MapLibre hi vol encabir la vista sencera, també la part que tapen la capçalera i el full,
 * i amb uns límits justos no deixava allunyar-se ni enquadrar un rànquing de punta a punta.
 * Constant de mòdul: el mapa es crea amb aquests valors i no es torna a muntar.
 */
export const camera: MapCamera = {
  center: [1.8, 41.75],
  zoom: 7.3,
  pitch: 50,
  minZoom: 6,
  maxZoom: 17,
  maxBounds: [-7, 35, 11, 49],
};

const isPhenomenon = (value?: string): value is ObjectiuIndex =>
  (OBJECTIUS_INDEX as readonly string[]).includes(value ?? '');

/**
 * La llista del catàleg: amb un fenomen, per índex (els que no hi tenen res a veure, al final); sense,
 * per nom, perquè les condicions no són una puntuació (TG-319). Sense fenomen, `clouds` és la franja
 * de núvols del marcador, perquè la fila digui en text el que el mapa diu amb el color (WCAG 1.4.1).
 */
export function catalogEntries(points: MapPoints, phenomenon: ObjectiuIndex | null) {
  return points.features
    .map(({ properties }) => {
      const index = properties.index;
      const shown = phenomenon && index && (index.actiu ?? !index.deDia) ? index : null;
      const clouds = phenomenon ? null : conditionsBand(properties.condicions);
      return { properties, index: shown, clouds };
    })
    .sort(
      (a, b) =>
        (b.index?.valor ?? -1) - (a.index?.valor ?? -1) ||
        a.properties.nom.localeCompare(b.properties.nom),
    );
}

/** El temps que la confirmació d'una proposta (TG-215) ocupa el lloc de l'avís del mapa. */
export const CONFIRMATION_MS = 5000;

/**
 * «A prop meu» (HU02) des del mapa sense cerca: `waiting` mentre es busca on és l'usuari i
 * `picking` si no se sap, per triar l'origen tocant el mapa.
 */
type Nearby = 'idle' | 'waiting' | 'picking';

/**
 * El rànquing «A prop meu» des d'un origen: s'obre a sobre del mapa, dins la pestanya Mapa (TG-278),
 * i enrere hi torna.
 */
function openNearby(origin: NearbyOrigin, lat: number, lon: number, place = '') {
  router.push({
    pathname: '/mapa/recomanacions',
    params: {
      aprop: origin,
      lat: String(roundCoord(lat)),
      lon: String(roundCoord(lon)),
      // Només per a la capçalera («Des de Girona…»): no va a l'API.
      ...(place ? { lloc: place } : {}),
    },
  });
}

/**
 * On tornen els resultats: la fitxa del fenomen, «A prop meu» del Mapa o «Què vols veure?»
 * d'Explora. El nom del fenomen ja és sencer a la capçalera: l'enrere diu «Fenomen».
 */
function resultsBack(params: RecommendationParams, t: TFunction) {
  if (params.esdevenimentId) {
    return { to: t('nav.origins.event'), fallback: `/calendari/${params.esdevenimentId}` as const };
  }
  if (params.aprop) return { to: t('tabs.map'), fallback: '/mapa' as const };
  return { to: t('tabs.explore'), fallback: '/' as const };
}

export function useMapViewModel() {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<
    RecommendationParams & {
      idMirador?: string;
      latMirador?: string;
      lonMirador?: string;
      nomMirador?: string;
    }
  >();
  const latMirador = Number(params.latMirador);
  const lonMirador = Number(params.lonMirador);
  const viewpoint =
    params.latMirador &&
    params.lonMirador &&
    Number.isFinite(latMirador) &&
    Number.isFinite(lonMirador)
      ? { lat: latMirador, lon: lonMirador, label: params.nomMirador ?? '', kind: 'spot' as const }
      : null;
  const location = useCurrentPlaceQuery();
  // `isStale` es llegeix en pintar: React Query només torna a pintar per les propietats llegides,
  // i així el hook sap quan la ubicació caduca encara que no passi res més.
  const { refetch, isStale } = location;
  const place = !location.isError && location.data?.status === 'ready' ? location.data.place : null;
  const userLocation = place ? { lat: place.lat, lon: place.lon } : null;
  const [hintSeen, setHintSeen] = useState(false);
  // La pista del tutorial (08), el primer cop que s'obre el Mapa (TG-300).
  const tutorialHint = useMapHint();
  const [listSearch, setListSearch] = useState('');
  const [viewpointName, setViewpointName] = useState('');
  const [fromList, setFromList] = useState(false);
  const catalogList = params.catalog === '1';
  // Sense fenomen, el mapa ensenya les condicions (TG-319); la llista rep el del mapa per paràmetre.
  const [chosen, setChosen] = useState<ObjectiuIndex | null>(null);
  const phenomenon = catalogList ? (isPhenomenon(params.fenomen) ? params.fenomen : null) : chosen;
  const [phenomenonOpen, setPhenomenonOpen] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState<MapPoints['features'][number] | null>(null);
  const [nearby, setNearby] = useState<Nearby>('idle');
  const [pickedOrigin, setPickedOrigin] = useState<{ lat: number; lon: number } | null>(null);
  // Si mentre tria al mapa arriba la ubicació (ha donat el permís a la configuració), torna el botó.
  const mode = place && nearby === 'picking' ? 'idle' : nearby;
  // Cada cerca té un número: si en acabar ja no és l'última, o el mapa no es veu, no obre res.
  const search = useRef(0);

  useFocusEffect(
    useCallback(
      () => () => {
        search.current++;
        setNearby((current) => (current === 'waiting' ? 'idle' : current));
      },
      [],
    ),
  );

  // Tornant de la configuració amb el permís donat, es torna a llegir la ubicació.
  useEffect(() => {
    if (nearby !== 'picking') return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => subscription.remove();
  }, [nearby, refetch]);

  /** Busca on és l'usuari (o espera la cerca en curs) i obre el rànquing; si no se sap, a triar. */
  const findMe = async () => {
    const id = ++search.current;
    setNearby('waiting');
    const result = await askForLocation(() => refetch({ cancelRefetch: false }));
    if (id !== search.current) return;
    const current = result.isError ? undefined : result.data;
    if (current?.status === 'ready') {
      setNearby('idle');
      openNearby('aqui', current.place.lat, current.place.lon, current.place.name);
    } else {
      setNearby('picking');
    }
  };

  const { heading, active: locationActive } = useDeviceHeading(userLocation !== null);
  // Amb una cerca de «Què vols veure?», el mapa ensenya el rànquing i no tot el catàleg (TG-102).
  const recommendations = useRecommendationsViewModel();
  const query = useMapPointsQuery(recommendations === null, phenomenon);
  const points = recommendations?.points ?? query.data ?? query.positions ?? EMPTY_MAP_POINTS;
  // En un rànquing, els cors només acompanyen els punts que hi apareixen.
  const { user } = useAuthState();
  const signedIn = user !== null;
  const viewpointsQuery = useViewpointsQuery(signedIn);
  const viewpoints = viewpointsQuery.data;
  const favorites = useFavoritesQuery(signedIn).data;
  const personal = useMemo<PersonalMarkers>(
    () => ({
      viewpoints: signedIn ? (viewpoints ?? []) : [],
      favorites: signedIn
        ? (favorites ?? [])
            .filter(
              ({ id }) => !recommendations || points.features.some((p) => p.properties.id === id),
            )
            .map(({ id, lat, lon }) => ({ id, lat, lon }))
        : [],
    }),
    [signedIn, viewpoints, favorites, recommendations, points],
  );
  const spot = useMapSpot(place, points, {
    signedIn,
    viewpoints,
    initialSpot: viewpoint && {
      lat: viewpoint.lat,
      lon: viewpoint.lon,
      ...(params.idMirador ? { viewpointId: params.idMirador } : {}),
    },
  });
  const pickSpot = spot.pick;
  useFocusEffect(
    useCallback(() => {
      if (catalogList) return;
      const selected = openViewpoint.consume();
      if (!selected) return;
      setFromList(true);
      setViewpointName(selected.name);
      setSelectedPoint(null);
      pickSpot(selected.lat, selected.lon, selected.id);
    }, [catalogList, pickSpot]),
  );
  const currentPoint = selectedPoint
    ? (points.features.find(({ properties }) => properties.id === selectedPoint.properties.id) ??
      null)
    : null;
  const conditions =
    currentPoint && !phenomenon ? pointConditions(currentPoint.properties.condicions, t) : null;
  const cardConditions = conditions && {
    ...conditions,
    rows: conditions.rows.map((row) => {
      const circumference = 2 * Math.PI * 29;
      return {
        ...row,
        ring: svgIcon(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="none" stroke="${colors.vora}" stroke-width="4"/><circle cx="32" cy="32" r="29" fill="none" stroke="${colors[row.level]}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(row.value / 100) * circumference} ${circumference}" transform="rotate(-90 32 32)"/></svg>`,
        ),
      };
    }),
  };
  const cardTime = Number.isFinite(query.hour)
    ? new Intl.DateTimeFormat(i18n.resolvedLanguage ?? 'ca', {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(query.hour * 60 * 60 * 1000)
    : undefined;

  // En tornar d'una proposta enviada (TG-215): es tanca la targeta del lloc i la confirmació ocupa
  // uns segons el lloc de l'avís. Es llegeix un sol cop: no torna en recuperar el focus.
  const [confirmed, setConfirmed] = useState(false);
  const clearSpot = spot.clear;
  useFocusEffect(
    useCallback(() => {
      if (!proposalConfirmation.consume()) return;
      clearSpot();
      setConfirmed(true);
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(
          `${t('proposePoint.sent.title')}. ${t('proposePoint.sent.description')}`,
        );
      }
    }, [clearSpot, t]),
  );
  useEffect(() => {
    if (!confirmed) return;
    const timer = setTimeout(() => setConfirmed(false), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [confirmed]);
  // Amb un fenomen calculat però que ara no passa enlloc (la posta de nit, cap pluja activa…).
  const inactive =
    phenomenon !== null &&
    points.features.some(({ properties }) => properties.index) &&
    !points.features.some(({ properties }) => properties.index?.actiu);
  const isLoading =
    query.isPending || ((query.isError || points.features.length === 0) && query.isFetching);
  const notice = recommendations
    ? null
    : confirmed
      ? {
          kind: 'confirmation' as const,
          title: t('proposePoint.sent.title'),
          description: t('proposePoint.sent.description'),
        }
      : isLoading
        ? { kind: 'loading' as const, title: t('map.pointsLoading'), description: null }
        : query.isError
          ? { kind: 'error' as const, title: t('map.pointsError'), description: null }
          : points.features.length === 0
            ? {
                kind: 'empty' as const,
                title: t('map.pointsEmpty'),
                description: t('map.pointsEmptyHint'),
              }
            : inactive
              ? {
                  kind: 'inactive' as const,
                  title: t('map.inactive'),
                  description: t('map.inactiveHint'),
                }
              : null;
  const denied = location.data?.status === 'denied' ? location.data : null;
  // L'origen d'un rànquing «A prop meu» triat al mapa: la ubicació de l'usuari ja es veu sola.
  const picked = params.aprop === 'triat' ? parseQuery(params) : null;
  const selectedViewpoint =
    viewpoint && spot.spot?.lat === viewpoint.lat && spot.spot?.lon === viewpoint.lon;
  const spotCard =
    !recommendations && mode !== 'picking' && spot.card
      ? {
          ...spot.card,
          title:
            viewpointName ||
            (selectedViewpoint && viewpoint.label ? viewpoint.label : spot.card.title),
        }
      : null;

  const entries = catalogList
    ? catalogEntries(points, phenomenon).map(({ clouds, ...entry }) => ({
        ...entry,
        cloudBand: clouds,
        clouds: clouds ? t(`map.clouds.${clouds}`) : null,
      }))
    : [];
  const filteredViewpoints = (viewpoints ?? [])
    .filter(({ nom }) => foldSearch(nom).includes(foldSearch(listSearch)))
    .sort((a, b) => a.nom.localeCompare(b.nom));
  const listByIndex = entries.some(({ index }) => index);
  const filteredEntries = entries.filter(({ properties }) =>
    foldSearch(properties.nom + ' ' + properties.municipi).includes(foldSearch(listSearch)),
  );
  const bands = ['ras', 'jus', 'tap'] as const;

  return {
    catalogList,
    viewpointMode: viewpoint !== null,
    catalogEntries: filteredEntries.map((entry) => ({
      ...entry,
      favorite: signedIn && (favorites ?? []).some(({ id }) => id === entry.properties.id),
    })),
    favoriteLabel: t('map.favorite'),
    viewpoints: filteredViewpoints,
    viewpointsLoading: viewpointsQuery.isLoading,
    viewpointsError: viewpointsQuery.isError,
    retryViewpoints: () => void viewpointsQuery.refetch(),
    viewpointsLabel: t('map.viewpoints'),
    viewpointsErrorLabel: t('map.viewpointsError'),
    openViewpoint: (lat: number, lon: number, name: string, id: string) => {
      openViewpoint.set({ lat, lon, name, id });
      router.push('/mapa');
    },
    listSearch,
    setListSearch,
    listSearchLabel: t('comparison.search'),
    listNoMatches: t('map.listNoMatches'),

    // El rànquing d'una cerca porta l'índex de la millor hora (no les condicions): manté la xifra.
    markers: recommendations || phenomenon ? ('index' as const) : ('conditions' as const),
    phenomenonLabel: t(phenomenon ? `explore.goals.${phenomenon}` : 'map.conditions'),
    phenomenonHint: t('map.phenomenonSheet.hint'),
    phenomenonSheet: {
      open: phenomenonOpen,
      title: t('map.phenomenonSheet.title'),
      closeLabel: t('map.pick.close'),
      onOpen: () => setPhenomenonOpen(true),
      onClose: () => setPhenomenonOpen(false),
      options: [null, ...OBJECTIUS_INDEX].map((id) => ({
        id: id ?? 'condicions',
        label: t(id ? `explore.goals.${id}` : 'map.conditions'),
        description: id ? null : t('map.phenomenonSheet.conditions'),
        selected: id === phenomenon,
        onPress: () => {
          setChosen(id);
          setPhenomenonOpen(false);
        },
      })),
    },
    listLabel: t('map.list'),
    legendLabel: t('map.legend'),
    attributionCloseLabel: t('map.pick.close'),
    listTitle: t('map.placesTitle'),
    pointsTitle: t('map.listTitle'),
    viewpointHint: t('map.viewpointHint'),
    pointHint: t('map.pointHint'),
    listOrder: t(listByIndex ? 'map.listOrderIndex' : 'map.listOrderName'),
    // La llista penja del Mapa: sense historial, hi torna (ADR-0043).
    listBack: { to: t('tabs.map'), fallback: '/mapa' as const },
    openList: () =>
      router.push({
        pathname: '/mapa/recomanacions',
        params: { catalog: '1', ...(phenomenon ? { fenomen: phenomenon } : {}) },
      }),
    // Sense fenomen, els núvols (els mateixos llindars, sense xifres); amb, les franges de l'índex.
    legend: phenomenon
      ? bands.map((franja, i) => ({
          franja,
          label: `${['70–100', '40–69', '0–39'][i]} · ${t(`index.level.${franja}`)}`,
        }))
      : bands.map((franja) => ({ franja, label: t(`map.clouds.${franja}`) })),
    userLocation,
    userHeading: heading,
    locationActive,
    userLocationLabel: t('map.userLocation'),
    points,
    notice,
    recommendations,
    origin: picked
      ? { ...picked.origen, label: t('map.origin'), kind: 'origin' as const }
      : mode === 'picking' && pickedOrigin
        ? { ...pickedOrigin, label: t('map.origin'), kind: 'spot' as const }
        : spotCard && spot.spot
          ? {
              lat: spot.spot.lat,
              lon: spot.spot.lon,
              label: selectedViewpoint ? viewpoint.label : t('map.spot.marker'),
              kind: 'spot' as const,
            }
          : viewpoint,
    hint:
      hintSeen || recommendations || mode === 'picking'
        ? null
        : { title: t('map.spot.hint.title'), subtitle: t('map.spot.hint.subtitle') },
    tutorialHint: tutorialHint.visible ? { onDismiss: () => void tutorialHint.dismiss() } : null,
    spot: spotCard,
    selectedPoint:
      selectedPoint && !recommendations && mode !== 'picking' && !catalogList
        ? {
            point: currentPoint ?? selectedPoint,
            // Les propietats de la selecció anterior no pertanyen a la nova consulta.
            data: query.data ? (currentPoint?.properties ?? null) : null,
            phenomenon,
            loading: query.isPending || query.isFetching,
            error: query.isError,
            hour: query.hour,
            time: cardTime,
            conditions: cardConditions,
            retry: () => void query.refetch(),
            close: () => setSelectedPoint(null),
            open: () => {
              setSelectedPoint(null);
              router.push({
                pathname: '/punt/[id]',
                params: { id: selectedPoint.properties.id, des: 'mapa' },
              });
            },
          }
        : null,
    compare:
      recommendations || mode === 'picking'
        ? null
        : {
            label: t('comparison.title'),
            onPress: () =>
              router.push({
                pathname: '/mapa/comparacio',
                params: { des: catalogList ? 'llista' : 'mapa' },
              }),
          },
    nearby:
      recommendations || mode === 'picking' || spotCard
        ? null
        : {
            label: t('recommendations.nearby.label'),
            hint: t('map.nearby'),
            loading: mode === 'waiting',
            onPress: () => {
              // Una ubicació de fa més de 5 min es torna a llegir: l'usuari pot haver-se mogut.
              if (place && !isStale) openNearby('aqui', place.lat, place.lon, place.name);
              else if (mode === 'idle') void findMe();
            },
          },
    picker:
      mode === 'picking'
        ? {
            title: t('map.pick.title'),
            description: t(denied ? 'map.pick.denied' : 'map.pick.error'),
            // Si el sistema encara ho deixa, es torna a demanar el permís; si no, a la configuració.
            action: !denied
              ? { label: t('map.retry'), onPress: () => void findMe() }
              : denied.canAskAgain
                ? { label: t('map.pick.allow'), onPress: () => void findMe() }
                : { label: t('map.pick.settings'), onPress: () => void Linking.openSettings() },
            confirm: pickedOrigin
              ? {
                  label: t('map.pick.confirm'),
                  onPress: () => {
                    setNearby('idle');
                    openNearby('triat', pickedOrigin.lat, pickedOrigin.lon);
                    setPickedOrigin(null);
                  },
                }
              : null,
            closeLabel: t('map.pick.close'),
            onClose: () => {
              setNearby('idle');
              setPickedOrigin(null);
            },
          }
        : null,
    personal,
    saveViewpoint: spot.saveSheet,
    // Un mirador obre el full del lloc amb el seu nom; triant d'on surts, és un origen com un altre.
    onViewpointPress: recommendations
      ? undefined
      : async (id: string) => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          const mirador = viewpoints?.find((item) => item.id === id);
          if (mode === 'picking') {
            if (mirador) setPickedOrigin({ lat: mirador.lat, lon: mirador.lon });
            return;
          }
          search.current++;
          setNearby('idle');
          setHintSeen(true);
          setViewpointName('');
          setSelectedPoint(null);
          spot.pickViewpoint(id);
        },
    onMapPress:
      mode === 'picking'
        ? async (lat: number, lon: number) => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPickedOrigin({ lat, lon });
          }
        : recommendations
          ? undefined
          : async (lat: number, lon: number) => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              // Un «A prop meu» que encara busca la ubicació ja no obre el rànquing.
              search.current++;
              setNearby('idle');
              setHintSeen(true);
              // Tocar el mapa és fer el que diu la pista del tutorial: ja no cal tornar-la a ensenyar.
              if (tutorialHint.visible) void tutorialHint.dismiss();
              setViewpointName('');
              setSelectedPoint(null);
              spot.pick(lat, lon);
            },
    // Sense cerca, el mapa és l'arrel de la pestanya Mapa (TG-278): no hi ha on tornar. Els
    // resultats tornen a la pestanya d'on s'han obert, o al fenomen del Calendari (ADR-0043).
    back: fromList
      ? { to: t('map.list'), fallback: '/mapa' as const }
      : viewpoint
        ? { to: t('viewpoints.title'), fallback: '/miradors' as const }
        : recommendations
          ? resultsBack(params, t)
          : null,
    retryLabel: t('map.retry'),
    retry: () => {
      void query.refetch();
    },
    openPoint: async (id: string) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (recommendations) recommendations.openPoint(id);
      else if (catalogList || mode === 'picking') {
        router.push({
          pathname: '/punt/[id]',
          params: { id, des: catalogList ? 'llista' : 'mapa' },
        });
      } else {
        const point = points.features.find(({ properties }) => properties.id === id);
        if (point) {
          search.current++;
          setNearby('idle');
          setHintSeen(true);
          spot.clear();
          setSelectedPoint(point);
        }
      }
    },
    viewpointLocation: viewpointName ? spot.spot : null,
    mapStyle: nightStyle,
    camera: viewpoint
      ? { ...camera, center: [viewpoint.lon, viewpoint.lat] as [number, number], zoom: 13 }
      : camera,
    accessibilityLabel: t('map.a11y'),
  };
}
