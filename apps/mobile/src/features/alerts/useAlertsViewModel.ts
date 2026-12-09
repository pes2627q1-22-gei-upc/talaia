import type { Alerta } from '@talaia/shared';
import { queryOptions, useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { formatHour } from '@/features/explore/exploreModel';
import { placeName } from '@/features/explore/locationRepository';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';

import { summarizeAlert } from './alertSentence';
import { ALERTS_KEY, alertsRepository, useAlertsQuery } from './alertsRepository';
import { notifyTypeOf } from './newAlertModel';
import { useDeleteAlert } from './useDeleteAlert';
import { useReachSheet } from './useReachSheet';

/** L'estat dels avisos del mòbil, a dalt de la llista (TG-318). */
export type PushNotice = {
  on: boolean;
  message: string;
  action?: { label: string; onPress: () => void };
};

/**
 * El nom d'un lloc no canvia: un cop trobat, es guarda mentre l'app és oberta. Si surt buit (sense
 * xarxa, o el geocodificador tarda massa), no es dona per bo: es torna a buscar en tornar a la
 * pantalla, a l'app o a la xarxa (revisió de la #247).
 */
const placeNameQuery = ({ lat, lon }: { lat: number; lon: number }) =>
  queryOptions({
    queryKey: ['placeName', lat, lon],
    queryFn: () => placeName(lat, lon),
    staleTime: (query) => (query.state.data ? Infinity : 0),
    retry: false,
  });

/**
 * «Alertes» (HU19, redisseny 20, TG-318): cada alerta en una frase (`describeAlert`), si és activa i
 * l'interruptor. Prémer una alerta l'obre per editar-la (HU18); lliscar-la cap a l'esquerra mostra
 * una paperera (HU20).
 *
 * A dalt, si el mòbil deixa enviar avisos (HU17, criteri 4). Si no, «Activa'ls» demana el permís o,
 * si el sistema ja l'ha denegat, obre la configuració. El permís també es demana sol en crear una
 * alerta (`useNewAlertViewModel`), en activar-ne una amb l'interruptor i en obrir aquesta pantalla
 * amb alguna alerta ja activa (les creades abans de TG-152, que no l'havien demanat mai).
 */
export function useAlertsViewModel() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const alerts = useAlertsQuery();
  const { permission, requestPermission } = usePushPermission();
  const deletion = useDeleteAlert();

  // Un sol cop per pantalla, sigui en obrir-la o amb l'interruptor: activar-ne una també fa que hi
  // hagi una alerta activa (optimista), i el diàleg no ha de sortir dues vegades. Si l'usuari el
  // tanca sense triar, tampoc no l'hi tornem a posar.
  const permissionAsked = useRef(false);
  const askPermissionOnce = () => {
    if (permissionAsked.current || permission !== 'undetermined') return;
    permissionAsked.current = true;
    void requestPermission();
  };
  const hasActiveAlert = alerts.data?.some((alert) => alert.activa) ?? false;
  useEffect(() => {
    if (permissionAsked.current || permission !== 'undetermined' || !hasActiveAlert) return;
    permissionAsked.current = true;
    void requestPermission();
  }, [permission, hasActiveAlert, requestPermission]);

  const setActiveInCache = (id: string, activa: boolean) =>
    queryClient.setQueryData<Alerta[]>(ALERTS_KEY, (list) =>
      list?.map((alert) => (alert.id === id ? { ...alert, activa } : alert)),
    );

  // En tornar-ne a activar una, diu si ja es compleix (HU48).
  const reach = useReachSheet();

  // L'interruptor canvia a l'instant (optimista); si l'API falla, només aquella alerta torna on
  // era (les altres que s'hagin tocat mentrestant es queden com estan) i ho diu.
  const toggle = useMutation({
    mutationFn: ({ id, activa }: { id: string; activa: boolean }) =>
      alertsRepository.setActive(id, activa),
    onMutate: async ({ id, activa }) => {
      await queryClient.cancelQueries({ queryKey: ALERTS_KEY });
      setActiveInCache(id, activa);
    },
    onError: (_error, { id, activa }) => setActiveInCache(id, !activa),
    onSuccess: (alert, { activa }) => {
      if (activa) reach.show(alert, 'activated');
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ALERTS_KEY }),
  });

  // L'API només desa les coordenades de l'origen: el nom surt del geocodificador del mòbil.
  const names = useQueries({
    queries: (alerts.data ?? []).map((alert) => placeNameQuery(alert.origen)),
  });

  // Mentre es llegeix el permís (`null`), no diu res: no surt «desactivats» un instant.
  const pushNotice: PushNotice | null =
    permission === null
      ? null
      : permission === 'granted'
        ? { on: true, message: t('alerts.pushOn') }
        : permission === 'unavailable'
          ? { on: false, message: t('alerts.pushUnavailable') }
          : {
              on: false,
              message: t('alerts.pushOff'),
              action: {
                label: t('alerts.pushEnable'),
                // Si el sistema ja l'ha denegat, el diàleg no tornaria a sortir.
                onPress: () =>
                  void (permission === 'denied' ? Linking.openSettings() : requestPermission()),
              },
            };

  const state = alerts.isPending
    ? ('loading' as const)
    : alerts.isError
      ? ('error' as const)
      : alerts.data.length === 0
        ? ('empty' as const)
        : ('list' as const);

  return {
    title: t('alerts.title'),
    state,
    items: (alerts.data ?? []).map((alert, index) => {
      const name = t(`explore.goals.${alert.objectiu}`);
      const notifyType = notifyTypeOf(alert);
      return {
        id: alert.id,
        goal: alert.objectiu,
        name,
        // El tipus d'avís, amb la seva icona: «Cada nit a les 21:00» o «Quan l'índex arribi a 70».
        notify: {
          type: notifyType,
          text: t(`alerts.notify.${notifyType}.text`, {
            hour: formatHour(alert.horaAvis ?? 0),
            index: alert.indexMinim,
          }),
        },
        summary: summarizeAlert(alert, { kind: 'zone', name: names[index]?.data ?? '' }, t),
        active: alert.activa,
        status: t(alert.activa ? 'alerts.status.on' : 'alerts.status.off'),
        toggleLabel: t('alerts.toggle', { name }),
        editHint: t('alerts.editHint'),
        onPress: () => router.push({ pathname: '/alerta/[id]', params: { id: alert.id } }),
        onToggle: (activa: boolean) => {
          if (activa) askPermissionOnce();
          toggle.mutate({ id: alert.id, activa });
        },
        delete: {
          label: t('alerts.delete.rowLabel', { name }),
          onPress: () => deletion.confirmDelete(alert.id, name),
        },
      };
    }),
    toggleError: toggle.isError ? t('alerts.toggleError') : null,
    empty: { title: t('alerts.emptyTitle'), message: t('alerts.emptyMessage') },
    error: {
      title: t('alerts.errorTitle'),
      retry: { label: t('alerts.retry'), onPress: () => void alerts.refetch() },
    },
    create: { label: t('alerts.create'), onPress: () => router.push('/nova-alerta') },
    // S'obre des del Perfil (TG-278): ja no és una pestanya.
    back: { to: t('tabs.profile'), fallback: '/perfil' as const },
    pushNotice,
    deleteSheet: deletion.sheet,
    reachSheet: reach.sheet,
  };
}
