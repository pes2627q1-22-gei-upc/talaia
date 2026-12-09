import { MAX_MIRADORS_PERSONALS, MAX_NOM_MIRADOR, type MiradorPersonal } from '@talaia/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '@/core/api/httpClient';

import { viewpointsKey, viewpointsRepository } from './viewpointsRepository';

type Place = { lat: number; lon: number };

/** Els errors de `POST /perfil/miradors` (`services/api/src/routes/miradors.ts`). */
type SaveError = 'nameTaken' | 'limit' | 'sameSpot' | 'outside' | 'network';

function saveError(error: unknown): SaveError {
  if (!(error instanceof ApiError)) return 'network';
  switch (error.code) {
    case 'viewpoint_name_taken':
      return 'nameTaken';
    case 'viewpoint_limit_reached':
      return 'limit';
    case 'viewpoint_already_exists':
      return 'sameSpot';
    case 'fora_de_catalunya':
      return 'outside';
    default:
      return 'network';
  }
}

/**
 * «Desa com a mirador» (HU51, TG-311): el full que demana el nom d'un lloc del mapa i el desa a
 * `/perfil/miradors`. Si falla, el nom es conserva per tornar-ho a provar.
 */
export function useSaveViewpointViewModel(onSaved: (mirador: MiradorPersonal) => void) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [place, setPlace] = useState<Place | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<SaveError | null>(null);
  const save = useMutation({
    mutationFn: (mirador: Place & { nom: string }) => viewpointsRepository.create(mirador),
    onSuccess: (mirador) => {
      client.setQueryData<MiradorPersonal[]>(viewpointsKey, (current) => [
        ...(current ?? []).filter(({ id }) => id !== mirador.id),
        mirador,
      ]);
      void client.invalidateQueries({ queryKey: viewpointsKey });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      AccessibilityInfo.announceForAccessibility(t('viewpoints.save.saved', { name: mirador.nom }));
      setPlace(null);
      setName('');
      onSaved(mirador);
    },
    onError: (failure) => setError(saveError(failure)),
  });

  const trimmed = name.trim();
  const tooLong = trimmed.length > MAX_NOM_MIRADOR;
  const submit = () => {
    if (!place || !trimmed || tooLong || save.isPending) return;
    setError(null);
    save.mutate({ nom: trimmed, lat: place.lat, lon: place.lon });
  };

  return {
    /** Obre el full per a un lloc. El nom d'un intent anterior que ha fallat es conserva. */
    open: (next: Place) => {
      if (place?.lat !== next.lat || place?.lon !== next.lon) setError(null);
      setPlace(next);
    },
    sheet: {
      visible: place !== null,
      title: t('viewpoints.save.title'),
      description: t('viewpoints.save.description'),
      closeLabel: t('viewpoints.save.close'),
      onClose: () => {
        if (!save.isPending) setPlace(null);
      },
      name: {
        label: t('viewpoints.save.name'),
        placeholder: t('viewpoints.save.placeholder'),
        value: name,
        maxLength: MAX_NOM_MIRADOR,
        counter: t('viewpoints.save.counter', { length: trimmed.length, max: MAX_NOM_MIRADOR }),
        onChange: (value: string) => {
          setName(value);
          if (error === 'nameTaken') setError(null);
        },
        error: error === 'nameTaken' ? t('viewpoints.save.errors.nameTaken') : null,
      },
      error:
        error && error !== 'nameTaken'
          ? t(`viewpoints.save.errors.${error}`, { max: MAX_MIRADORS_PERSONALS })
          : null,
      submit: {
        label: t(save.isPending ? 'viewpoints.save.saving' : 'viewpoints.save.submit'),
        disabled: !trimmed || tooLong || save.isPending,
        onPress: submit,
      },
    },
  };
}

export type SaveViewpointSheetModel = ReturnType<typeof useSaveViewpointViewModel>['sheet'];
