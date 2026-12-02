import type { Alerta } from '@talaia/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { formatHour, travelParts } from '@/features/explore/exploreModel';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';

import { ALERTS_KEY, alertsRepository, useAlertsQuery } from './alertsRepository';
import { kmToTravel, notifyTypeOf } from './newAlertModel';
import { useDeleteAlert } from './useDeleteAlert';
import { useReachSheet } from './useReachSheet';

export type PushNotice = {
  message: string;
  action?: { label: string; onPress: () => void };
};

/**
 * Pestanya «Alertes» (HU19, mockup 10): les alertes de l'usuari amb l'interruptor d'activació.
 * Prémer una alerta l'obre per editar-la (HU18); lliscar-la cap a l'esquerra mostra una paperera
 * (HU20).
 *
 * HU17, criteri 4: sense permís de notificacions, l'app continua igual i la pantalla d'alertes
 * ho diu. «No demanat» no es mostra: el permís es demana en crear una alerta (`useNewAlertViewModel`),
 * en activar-ne una amb l'interruptor i en obrir aquesta pantalla amb alguna alerta ja activa
 * (les creades abans de TG-152, que no l'havien demanat mai).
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

  const travelLabel = (km: number) => {
    const { hours, minutes } = travelParts(kmToTravel(km));
    return !hours
      ? t('alerts.new.travel.minutes', { minutes })
      : minutes
        ? t('alerts.new.travel.hoursMinutes', { hours, minutes })
        : t('alerts.new.travel.hours', { hours });
  };

  let pushNotice: PushNotice | null = null;
  if (permission === 'denied') {
    pushNotice = {
      message: t('alerts.pushDenied'),
      action: { label: t('alerts.openSettings'), onPress: () => void Linking.openSettings() },
    };
  } else if (permission === 'unavailable') {
    pushNotice = { message: t('alerts.pushUnavailable') };
  }

  const state = alerts.isPending
    ? ('loading' as const)
    : alerts.isError
      ? ('error' as const)
      : alerts.data.length === 0
        ? ('empty' as const)
        : ('list' as const);

  return {
    title: t('alerts.title'),
    subtitle: t('alerts.subtitle'),
    state,
    items: (alerts.data ?? []).map((alert) => {
      const name = t(`explore.goals.${alert.objectiu}`);
      const notifyType = notifyTypeOf(alert);
      const travel = travelLabel(alert.distanciaMaxKm);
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
        // En arribar-hi, l'índex ja surt a l'avís.
        summary:
          notifyType === 'reach'
            ? t('alerts.summaryTravel', { travel })
            : t('alerts.summary', { travel, index: alert.indexMinim }),
        active: alert.activa,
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
    back: { label: t('alerts.back'), onPress: () => router.back() },
    pushNotice,
    deleteSheet: deletion.sheet,
    reachSheet: reach.sheet,
  };
}
