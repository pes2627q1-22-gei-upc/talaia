import { useMutation, useQueryClient, type Query } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Platform } from 'react-native';

import { ApiError } from '@/core/api/httpClient';

import { OBSERVATIONS_KEY } from './observationKeys';
import { observationsRepository } from './observationsRepository';

/** El detall d'aquesta observació (`useObservationQuery`): `['observacions', 'detail', …, id]`. */
const isDetailOf = (id: string) => (query: Query) =>
  query.queryKey[1] === 'detail' && query.queryKey[query.queryKey.length - 1] === id;

/**
 * «Esborra l'observació» del detall (HU24, TG-205). Sempre demana confirmació en un full
 * (`ConfirmationSheet`): no es pot desfer. En acabar, torna on era (l'historial o el resum, com el
 * botó enrere) i refresca totes les observacions. Si falla, el full es queda obert amb l'error, que
 * a iOS també s'anuncia, i es pot tornar a provar o cancel·lar.
 *
 * `puntId` és el punt del catàleg de l'observació (`null` si és d'un mirador o encara no s'ha
 * carregat): la fitxa d'aquest punt també es refresca, perquè la mitjana del lloc (HU53) ja no ha
 * de comptar la `valoracioLloc` esborrada, com en crear-ne una. El detall no diu si n'hi havia,
 * així que es fa sempre que és d'un punt.
 */
export function useDeleteObservationViewModel(id: string, fallback: Href, puntId: string | null) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const deleted = () => {
    setOpen(false);
    if (router.canDismiss()) router.back();
    else router.replace(fallback);
    // El detail d'aquesta no es torna a demanar: seria un 404 mentre la pantalla encara es veu.
    const others = isDetailOf(id);
    void queryClient.invalidateQueries({
      queryKey: OBSERVATIONS_KEY,
      predicate: (query) => !others(query),
    });
    // `pointKeys.detail`, en tots els idiomes.
    if (puntId) void queryClient.invalidateQueries({ queryKey: ['punts', 'detail', puntId] });
  };

  const remove = useMutation({
    mutationFn: () => observationsRepository.remove(id),
    onSuccess: deleted,
    onError: (error) => {
      // Ja no hi és (esborrada des d'un altre mòbil): per a l'usuari, és el mateix.
      if (error instanceof ApiError && error.code === 'observation_not_found') deleted();
    },
  });

  const error =
    remove.isError &&
    !(remove.error instanceof ApiError && remove.error.code === 'observation_not_found')
      ? t('observationHistory.delete.error')
      : null;

  // A iOS, VoiceOver no llegeix sol el missatge que apareix (com a `PointPhotos`).
  useEffect(() => {
    if (open && error && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(error);
  }, [open, error]);

  // Mentre s'esborra, el full no es tanca: la petició ja ha sortit i no s'ha de donar a entendre
  // que s'ha cancel·lat.
  const close = () => {
    if (remove.isPending) return;
    setOpen(false);
    remove.reset();
  };

  return {
    action: {
      label: t('observationHistory.delete.action'),
      onPress: () => {
        remove.reset();
        setOpen(true);
      },
    },
    sheet: {
      visible: open,
      title: t('observationHistory.delete.title'),
      message: t('observationHistory.delete.message'),
      error,
      cancelLabel: t('observationHistory.delete.cancel'),
      confirmLabel: t('observationHistory.delete.confirm'),
      disabled: remove.isPending,
      cancelDisabled: remove.isPending,
      onCancel: close,
      onConfirm: () => remove.mutate(),
    },
  };
}
