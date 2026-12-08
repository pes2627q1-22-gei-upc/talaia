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
  TRAVEL,
} from '@/features/explore/exploreModel';
import { placeName } from '@/features/explore/locationRepository';
import { useOriginField } from '@/features/explore/useOriginField';
import { nightStyle } from '@/features/map/style/nightStyle';
import { camera } from '@/features/map/useMapViewModel';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';
import { elision, formatTravel } from '@/features/recommendations/recommendationsModel';

import { describeAlert } from './alertSentence';
import { ALERT_LIMIT_REACHED, ALERTS_KEY, alertsRepository } from './alertsRepository';
import {
  alertChanges,
  bandOf,
  DEFAULT_NOTIFY_HOUR,
  INDEX_BANDS,
  kmToTravel,
  MIN_INDEX,
  NOTIFY_TYPES,
  type NotifyType,
  notifyTypeOf,
  travelToKm,
} from './newAlertModel';
import { useDeleteAlert } from './useDeleteAlert';
import { useReachSheet } from './useReachSheet';

type Coordinates = { lat: number; lon: number };
type Zone = Coordinates & { name: string };

const ORIGIN_MODES = ['current', 'zone'] as const;
type OriginMode = (typeof ORIGIN_MODES)[number];

/** L'hora d'exemple de la mostra de l'avís: la que hi posaria el worker és la millor de la nit. */
const SAMPLE_HOUR = 23;

/** Prou a prop per triar un municipi quan el mapa ja surt centrat en un lloc. */
const ZONE_ZOOM = 10;

/**
 * «Nova alerta» (HU16, mockup 11 i TG-318): fenomen, des d'on, fins on, índex mínim i quan avisar,
 * cada camp amb una ajuda a sota. A dalt, l'alerta en una frase (`describeAlert`), i al final, una
 * mostra de l'avís.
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
  const [travel, setTravel] = useState<number>(
    saved ? kmToTravel(saved.distanciaMaxKm) : TRAVEL.initial,
  );
  const [minIndex, setMinIndex] = useState<number>(saved?.indexMinim ?? MIN_INDEX.initial);
  // Un sol tipus d'avís (TG-268). Una alerta nova avisa a una hora, com al mockup 11.
  const [notifyType, setNotifyType] = useState<NotifyType>(saved ? notifyTypeOf(saved) : 'hour');
  const [notifyHour, setNotifyHour] = useState(saved?.horaAvis ?? DEFAULT_NOTIFY_HOUR);
  const [hourOpen, setHourOpen] = useState(false);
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
        distanciaMaxKm: travelToKm(travel),
        indexMinim: minIndex,
        avisaEnArribar: notifyType === 'reach',
        horaAvis: notifyType === 'hour' ? notifyHour : null,
      }
    : null;
  // En editar, només el que ha canviat; sense cap canvi, no hi ha res a desar.
  const changes = saved && form ? alertChanges(saved, form, travel) : null;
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

  const zoneField = zone
    ? {
        state: 'ready' as const,
        label: zone.name || t('alerts.new.zone.unnamed'),
        hint: t('alerts.new.zone.change'),
        onPress: openZone,
      }
    : {
        state: 'empty' as const,
        label: t('alerts.new.zone.empty'),
        hint: t('alerts.new.zone.pick'),
        onPress: openZone,
      };

  const band = bandOf(minIndex);
  const travelText = formatTravel(t, travel);
  // L'alerta tal com quedarà, en una frase de text (TG-318): es llegeix sense saber cap paràmetre.
  const summary = describeAlert(
    {
      objectiu: goal,
      indexMinim: minIndex,
      distanciaMaxKm: travelToKm(travel),
      avisaEnArribar: notifyType === 'reach',
      horaAvis: notifyType === 'hour' ? notifyHour : null,
    },
    originMode === 'current' ? { kind: 'current' } : { kind: 'zone', name: zone?.name ?? '' },
    t,
  );

  const error = !save.error
    ? null
    : save.error instanceof ApiError && save.error.code === ALERT_LIMIT_REACHED
      ? t('alerts.new.errors.limit')
      : t(`alerts.${mode}.errors.generic`);

  return {
    title: t(`alerts.${mode}.title`),
    /** Una tasca: la ✕ tanca sense desar (ADR-0043). */
    close: { onPress: () => router.back() },
    summary,
    goalTitle: t('alerts.form.fields.goal'),
    goalHelp: t('alerts.form.help.goal'),
    goals: GRID_GOALS.map((id) => {
      const soon = SOON_GOALS.includes(id);
      return {
        id,
        label: t(`explore.goals.${id}`),
        badge: soon ? t('explore.soon') : undefined,
        disabled: soon,
        selected: goal === id,
        onPress: () => {
          if (!soon) setGoal(id);
        },
      };
    }),
    originTitle: t('alerts.form.fields.place'),
    originHelp: t('alerts.form.help.place'),
    originModes: {
      options: ORIGIN_MODES.map((mode) => t(`alerts.new.originModes.${mode}`)),
      selectedIndex: ORIGIN_MODES.indexOf(originMode),
      onChange: (index: number) => {
        const mode = ORIGIN_MODES[index] ?? 'current';
        setOriginMode(mode);
        // La primera vegada que es tria una zona, el mapa s'obre de seguida.
        if (mode === 'zone' && !zone) openZone();
      },
    },
    origin: originMode === 'current' ? current : zoneField,
    zoneSheet: {
      visible: zoneOpen,
      title: t('alerts.new.zone.title'),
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
      closeLabel: t('alerts.new.zone.close'),
      onClose: closeZone,
    },
    distance: {
      title: t('alerts.form.fields.distance'),
      help: t('alerts.form.help.distance'),
      label: travelText,
      value: travel,
      min: TRAVEL.min,
      max: TRAVEL.max,
      step: TRAVEL.step,
      minLabel: t('explore.travel.min'),
      maxLabel: t('explore.travel.max'),
      onChange: setTravel,
    },
    minIndex: {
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
      heading: t('alerts.sample.heading', {
        travel: travelText,
        context: elision(travelText),
      }),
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
