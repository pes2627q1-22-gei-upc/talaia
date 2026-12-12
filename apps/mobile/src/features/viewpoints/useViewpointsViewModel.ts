import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { MiradorPersonal } from '@talaia/shared';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useViewpointsQuery, viewpointsKey, viewpointsRepository } from './viewpointsRepository';

export function useViewpointsViewModel() {
  const { t, i18n } = useTranslation();
  const { user } = useAuthViewModel();
  const query = useViewpointsQuery(user !== null);
  const client = useQueryClient();
  const [selected, setSelected] = useState<MiradorPersonal | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => viewpointsRepository.remove(client, id),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: viewpointsKey });
      setSelected(null);
    },
  });
  const points = [...(query.data ?? [])].sort(
    (a, b) =>
      a.nom.localeCompare(b.nom, i18n.resolvedLanguage, { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  );
  return {
    t,
    query,
    points,
    selected,
    setSelected,
    remove,
    openMap: (point: MiradorPersonal) =>
      router.push({
        pathname: '/mirador-mapa',
        params: {
          idMirador: point.id,
          latMirador: String(point.lat),
          lonMirador: String(point.lon),
          nomMirador: point.nom,
        },
      }),
    edit: (id: string) => router.push({ pathname: '/mirador/[id]', params: { id } }),
  };
}
