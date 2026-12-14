import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { MiradorPersonal } from '@talaia/shared';
import { viewpointsKey, viewpointsRepository } from './viewpointsRepository';

export function useEditViewpointViewModel(point: MiradorPersonal) {
  const client = useQueryClient();
  const [name, setName] = useState(point.nom);
  const { i18n } = useTranslation();
  const formatDate = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? '—'
      : new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium' }).format(date);
  };
  const finish = async () => {
    await client.invalidateQueries({ queryKey: viewpointsKey });
    if (router.canDismiss()) router.back();
    else router.replace('/miradors');
  };
  const save = useMutation({
    mutationFn: () => viewpointsRepository.rename(client, point.id, { nom: name.trim() }),
    onSuccess: finish,
  });
  return {
    name,
    setName,
    save,
    coordinates: `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`,
    createdAt: formatDate(point.dataCreacio),
    updatedAt: formatDate(point.dataActualitzacio),
  };
}
