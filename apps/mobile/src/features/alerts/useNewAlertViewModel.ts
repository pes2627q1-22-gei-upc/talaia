import type { Alerta, AlertaCanvis, AlertaNova, ObjectiuObservacio } from '@talaia/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/core/api/httpClient';
import {
  formatHour,
  GRID_GOALS,
  HOURS,
  roundCoord,
  SOON_GOALS,
} from '@/features/explore/exploreModel';
import { placeName } from '@/features/explore/locationRepository';
import { useOriginField } from '@/features/explore/useOriginField';
import { nightStyle } from '@/features/map/style/nightStyle';
import { camera } from '@/features/map/useMapViewModel';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';
import { elision } from '@/features/recommendations/recommendationsModel';

import { type AlertPlace, goalInSentence, placeInSentence } from './alertSentence';
import { ALERT_LIMIT_REACHED, ALERTS_KEY, alertsRepository } from './alertsRepository';
import {
  alertChanges,
  bandOf,
  DEFAULT_NOTIFY_HOUR,
  DISTANCE,
  INDEX_BANDS,
  MIN_INDEX,
  NOTIFY_TYPES,
  type NotifyType,
  notifyTypeOf,
} from './newAlertModel';
import { useDeleteAlert } from './useDeleteAlert';
import { useReachSheet } from './useReachSheet';

type Coordinates = { lat: number; lon: number };
type Zone = Coordinates & { name: string };

const ORIGIN_MODES = ['current', 'zone'] as const;
type OriginMode = (typeof ORIGIN_MODES)[number];

/** Els buits de la frase (redisseny 21A). */
type Field = 'goal' | 'index' | 'distance' | 'place';

/** L'hora d'exemple de la mostra de l'avís: la que hi posaria el worker és la millor de la nit. */
const SAMPLE_HOUR = 23;

/** Prou a prop per triar un municipi quan el mapa ja surt centrat en un lloc. */
const ZONE_ZOOM = 10;

/**
 * «Nova alerta» (HU16, redisseny 21A, TG-318): una frase amb buits, «Avisa'm de [fenomen] quan
 * l'índex sigui de [70 o més], a menys de [60 km] de [lloc].» Cada buit obre el seu full i l'ajuda
 * de sota explica el que s'ha tocat. A sota, quan avisar (TG-268) i una mostra de l'avís.
 *
 * Amb `saved`, la mateixa pantalla edita aquella alerta (HU18): arrenca amb els seus valors, l'origen
 * desat surt com a zona i desa només el que canvia amb `PATCH /alertes/{id}`. `initialGoal` és el
 * paràmetre `objectiu` de la ruta (des de la fitxa d'un fenomen).
 */
export function useNewAlertViewModel(saved?: Alerta, initialGoal?: ObjectiuObservacio) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const push = usePushPermission();

  const mode = saved ? 'edit' : 'new';
  const [goal, setGoal] = useState<ObjectiuObservacio>(
    saved?.objectiu ?? (initialGoal && isPickable(initialGoal) ? initialGoal : 'cel_estrellat'),
  );
  const [originMode, setOriginMode] = useState<OriginMode>(saved ? 'zone' : 'current');
  // El nom de l'origen desat no es guarda: es busca a sota, com quan es tria una zona.
  const [zone, setZone] = useState<Zone | null>(saved ? { ...saved.origen, name: '' } : null);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [zoneDraft, setZoneDraft] = useState<Coordinates | null>(null);
  const [zoneNaming, setZoneNaming] = useState(false);
  const [distanceKm, setDistanceKm] = useState<number>(saved?.distanciaMaxKm ?? DISTANCE.initial);
  const [minIndex, setMinIndex] = useState<number>(saved?.indexMinim ?? MIN_INDEX.initial);
  // Un sol tipus d'avís (TG-268). Una alerta nova avisa a una hora, com al mockup 11.
  const [notifyType, setNotifyType] = useState<NotifyType>(saved ? notifyTypeOf(saved) : 'hour');
  const [notifyHour, setNotifyHour] = useState(saved?.horaAvis ?? DEFAULT_NOTIFY_HOUR);
  const [hourOpen, setHourOpen] = useState(false);
  // El buit que explica l'ajuda (de primer, l'índex, el que menys s'entén) i el full obert.
  const [activeField, setActiveField] = useState<Field>('index');
  const [openField, setOpenField] = useState<Exclude<Field, 'place'> | null>(null);
  const { origin: current, place } = useOriginField();

  // On comença el mapa de la zona: la triada abans, on és l'usuari o tota Catalunya.
  const zoneStart = zone ?? place;
  const mapStart = zoneStart
    ? { center: { lat: zoneStart.lat, lon: zoneStart.lon }, zoom: ZONE_ZOOM }
    : { center: { lat: camera.center[1], lon: camera.center[0] }, zoom: camera.zoom };

  const originPoint: Coordinates | null = originMode === 'current' ? place : zone;

  // Busca el nom de l'origen desat i el posa a la zona si encara és aquell punt.
  const savedLat = saved?.origen.lat;
  const savedLon = saved?.origen.lon;
  useEffect(() => {
    if (savedLat === undefined || savedLon === undefined) return;
    let current = true;
    void placeName(savedLat, savedLon).then((name) => {
      if (!current || !name) return;
      setZone((zone) =>
        zone?.lat === savedLat && zone.lon === savedLon ? { ...zone, name } : zone,
      );
    });
    return () => {
      current = false;
    };
  }, [savedLat, savedLon]);

  const form: AlertaNova | null = originPoint
    ? {
        objectiu: goal,
        // Tres decimals (~100 m): prou per a un radi en km i no guarda on viu l'usuari exactament.
        origen: { lat: roundCoord(originPoint.lat), lon: roundCoord(originPoint.lon) },
        distanciaMaxKm: distanceKm,
        indexMinim: minIndex,
        avisaEnArribar: notifyType === 'reach',
        horaAvis: notifyType === 'hour' ? notifyHour : null,
      }
    : null;
  // En editar, només el que ha canviat; sense cap canvi, no hi ha res a desar.
  const changes = saved && form ? alertChanges(saved, form) : null;
  const unchanged = changes !== null && Object.keys(changes).length === 0;

  // Abans de tornar a la llista, diu si l'alerta ja es compleix (HU48).
  const reach = useReachSheet(() => router.back());

  const save = useMutation({
    mutationFn: (request: { id: string; changes: AlertaCanvis } | { alert: AlertaNova }) =>
      'id' in request
        ? alertsRepository.update(request.id, request.changes)
        : alertsRepository.create(request.alert),
    onSuccess: async (_alert, request) => {
      await queryClient.invalidateQueries({ queryKey: ALERTS_KEY });
      // Sense permís no hi ha token i l'alerta no avisaria mai (TG-152): es demana un sol cop, en
      // crear-ne la primera. Si ja s'ha concedit o denegat, el sistema no el torna a mostrar.
      if (!saved && push.permission === 'undetermined') void push.requestPermission();
      // Una alerta desactivada no avisa: en editar-la, torna directament.
      if (!('id' in request)) reach.show(request.alert, 'created');
      else if (saved?.activa) reach.show({ ...saved, ...request.changes }, 'saved');
      else router.back();
    },
  });

  // En editar, també s'hi pot eliminar l'alerta (HU20): en acabar, torna a la llista.
  const deletion = useDeleteAlert(() => router.back());

  const canSave =
    form !== null && !unchanged && !save.isPending && !deletion.isDeleting && !reach.isOpen;
  const submit = () => {
    if (!canSave) return;
    save.mutate(saved && changes ? { id: saved.id, changes } : { alert: form });
  };

  // Cada confirmació té un número; obrir o tancar el mapa el canvia, i la resposta del nom d'una
  // confirmació antiga ja no desa la zona ni tanca el mapa.
  const namingRequest = useRef(0);

  // Cada cop que s'obre, el mapa torna a `mapStart` i n'agafa el centre com a esborrany: un centre
  // mogut i descartat no s'hi pot desar, i si després arriba la ubicació, el mapa (que no es mou)
  // i el que es desa continuen sent el mateix punt.
  const openZone = () => {
    namingRequest.current += 1;
    setZoneNaming(false);
    setZoneDraft(mapStart.center);
    setZoneOpen(true);
  };

  const closeZone = () => {
    namingRequest.current += 1;
    setZoneNaming(false);
    setZoneOpen(false);
  };

  const confirmZone = async () => {
    const picked = zoneDraft ?? mapStart.center;
    const request = ++namingRequest.current;
    setZoneNaming(true);
    const name = await placeName(picked.lat, picked.lon);
    if (request !== namingRequest.current) return;
    setZone({ ...picked, name });
    setZoneNaming(false);
    setZoneOpen(false);
  };

  // El lloc del darrer buit. Sense ubicació encara (buscant, sense permís), el que diu la fila.
  const alertPlace: AlertPlace | null =
    originMode === 'current'
      ? { kind: 'current' }
      : zone
        ? { kind: 'zone', name: zone.name }
        : null;
  const placeText =
    originMode === 'current' && current.state !== 'ready'
      ? current.label
      : alertPlace
        ? placeInSentence(alertPlace, t)
        : t('alerts.place.empty');
  const goalText = goalInSentence(goal, t);
  const band = bandOf(minIndex);
  const indexText = t('alerts.form.index', { index: minIndex });
  const distanceText = t('alerts.form.distance', { km: distanceKm });

  const text = (value: string) => ({ kind: 'text' as const, text: value });
  const chip = (field: Field, value: string) => ({
    kind: 'chip' as const,
    field,
    text: value,
    selected: activeField === field,
    accessibilityLabel: t('alerts.form.chipLabel', {
      field: t(`alerts.form.fields.${field}`),
      value,
    }),
    accessibilityHint: t('alerts.form.chipHint'),
    onPress: () => {
      setActiveField(field);
      if (field !== 'place') setOpenField(field);
    },
  });
  const closeField = () => setOpenField(null);

  const error = !save.error
    ? null
    : save.error instanceof ApiError && save.error.code === ALERT_LIMIT_REACHED
      ? t('alerts.new.errors.limit')
      : t(`alerts.${mode}.errors.generic`);

  return {
    title: t(`alerts.${mode}.title`),
    intro: t('alerts.form.intro'),
    /** Una tasca: la ✕ tanca sense desar (ADR-0043). */
    close: { onPress: () => router.back() },
    sentence: [
      text(t('alerts.form.goalBefore', { context: elision(goalText) })),
      chip('goal', goalText),
      text(t('alerts.form.indexBefore')),
      chip('index', indexText),
      text(t('alerts.form.distanceBefore')),
      chip('distance', distanceText),
      text(t('alerts.form.placeBefore', { context: elision(placeText) })),
      // El lloc obre el full del mapa, que reinicia `namingRequest` (un ref): fora de `chip`, que
      // s'executa en pintar.
      {
        ...chip('place', placeText),
        onPress: () => {
          setActiveField('place');
          openZone();
        },
      },
      text(t('alerts.form.end')),
    ],
    help: { label: t('alerts.form.helpLabel'), text: t(`alerts.form.help.${activeField}`) },
    goalSheet: {
      visible: openField === 'goal',
      title: t('alerts.form.fields.goal'),
      goals: GRID_GOALS.map((id) => {
        const soon = SOON_GOALS.includes(id);
        return {
          id,
          label: t(`explore.goals.${id}`),
          badge: soon ? t('explore.soon') : undefined,
          disabled: soon,
          selected: goal === id,
          // Triar-ne un ja omple el buit: el full es tanca.
          onPress: () => {
            if (soon) return;
            setGoal(id);
            closeField();
          },
        };
      }),
      doneLabel: t('alerts.form.done'),
      onClose: closeField,
    },
    indexSheet: {
      visible: openField === 'index',
      title: t('alerts.form.fields.index'),
      help: t('alerts.form.help.index'),
      label: t('alerts.new.minIndex.value', {
        index: minIndex,
        level: t(`index.level.${band}`).toLowerCase(),
      }),
      color: band,
      value: minIndex,
      min: MIN_INDEX.min,
      max: MIN_INDEX.max,
      step: MIN_INDEX.step,
      segments: INDEX_BANDS,
      minLabel: String(MIN_INDEX.min),
      maxLabel: String(MIN_INDEX.max),
      onChange: setMinIndex,
      doneLabel: t('alerts.form.done'),
      onClose: closeField,
    },
    distanceSheet: {
      visible: openField === 'distance',
      title: t('alerts.form.fields.distance'),
      help: t('alerts.form.help.distance'),
      label: distanceText,
      value: distanceKm,
      min: DISTANCE.min,
      max: DISTANCE.max,
      step: DISTANCE.step,
      minLabel: t('alerts.form.distance', { km: DISTANCE.min }),
      maxLabel: t('alerts.form.distance', { km: DISTANCE.max }),
      onChange: setDistanceKm,
      doneLabel: t('alerts.form.done'),
      onClose: closeField,
    },
    // El full del lloc: la ubicació actual o una zona triada movent el mapa sota l'agulla.
    placeSheet: {
      visible: zoneOpen,
      title: t('alerts.form.fields.place'),
      modes: {
        options: ORIGIN_MODES.map((mode) => t(`alerts.new.originModes.${mode}`)),
        selectedIndex: ORIGIN_MODES.indexOf(originMode),
        onChange: (index: number) => {
          const mode = ORIGIN_MODES[index] ?? 'current';
          setOriginMode(mode);
          // En passar a una zona, el mapa torna a començar on toca.
          if (mode === 'zone') openZone();
        },
      },
      mode: originMode,
      current,
      hint: t('alerts.new.zone.hint'),
      mapLabel: t('alerts.new.zone.map'),
      mapStyle: nightStyle,
      center: mapStart.center,
      zoom: mapStart.zoom,
      // El pont DOM espera una funció asíncrona.
      onCenterChange: async (center: Coordinates) => setZoneDraft(center),
      confirm: {
        label: zoneNaming ? t('alerts.new.zone.naming') : t('alerts.new.zone.confirm'),
        disabled: zoneNaming,
        onPress: () => void confirmZone(),
      },
      doneLabel: t('alerts.form.done'),
      closeLabel: t('alerts.new.zone.close'),
      onClose: closeZone,
    },
    notifyTitle: t('alerts.new.notify.title'),
    // Com un botó de ràdio: se'n tria un, i tornar a prémer el triat no el treu.
    notifyOptions: NOTIFY_TYPES.map((id) => ({
      id,
      label: t(`alerts.notify.${id}.title`),
      hint: t(`alerts.notify.${id}.text`, { hour: formatHour(notifyHour), index: minIndex }),
      selected: notifyType === id,
      onPress: () => setNotifyType(id),
    })),
    notifyHour:
      notifyType === 'hour'
        ? {
            label: t('alerts.new.notify.hourValue', { hour: formatHour(notifyHour) }),
            hint: t('alerts.new.notify.change'),
            note: t('alerts.new.notify.hourNote'),
            onPress: () => setHourOpen(true),
          }
        : null,
    hourSheet: {
      visible: hourOpen,
      title: t('alerts.new.notify.hourTitle'),
      hours: HOURS,
      format: formatHour,
      value: notifyHour,
      onChange: setNotifyHour,
      doneLabel: t('alerts.new.notify.done'),
      onClose: () => setHourOpen(false),
    },
    // «Així et sortirà»: el format dels avisos de veritat (`pushMessage` del worker, TG-154).
    sample: {
      title: t('alerts.sample.title'),
      app: t('alerts.sample.app'),
      now: t('alerts.sample.now'),
      heading: t('alerts.sample.heading', { km: distanceKm }),
      body: t('alerts.sample.body', { index: minIndex, hour: formatHour(SAMPLE_HOUR) }),
    },
    error,
    cta: {
      label: save.isPending ? t(`alerts.${mode}.saving`) : t(`alerts.${mode}.cta`),
      disabled: !canSave,
      onPress: submit,
    },
    remove: saved
      ? {
          label: deletion.label,
          disabled: deletion.isDeleting || save.isPending,
          onPress: () => deletion.confirmDelete(saved.id, t(`explore.goals.${saved.objectiu}`)),
        }
      : null,
    deleteSheet: deletion.sheet,
    reachSheet: reach.sheet,
  };
}

/** Un fenomen que es pot triar: de la graella i ja amb índex. */
function isPickable(goal: ObjectiuObservacio): boolean {
  return (GRID_GOALS as readonly ObjectiuObservacio[]).includes(goal) && !SOON_GOALS.includes(goal);
}
