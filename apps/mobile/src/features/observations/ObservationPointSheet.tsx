import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useMapPointsQuery } from '@/features/map/mapRepository';
import { PointSheet } from '@/features/plans/PointSheet';
import { searchPoints, type PointOption } from '@/features/plans/planModel';

import { observationsRepository } from './observationsRepository';

export type ObservationPlace = PointOption & { kind: 'punt' | 'mirador' };

export function ObservationPointSheet({
  selected,
  onSelect,
  onClose,
}: {
  selected: ObservationPlace | null;
  onSelect: (point: ObservationPlace) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const points = useMapPointsQuery();
  const { user } = useAuthViewModel();
  const miradors = useQuery({
    queryKey: ['miradors', user?.id],
    queryFn: ({ signal }) => observationsRepository.miradors(signal),
    enabled: !!user,
  });
  const options: ObservationPlace[] = [
    ...searchPoints(
      (miradors.data ?? []).map(({ id, nom }) => ({
        id,
        nom,
        municipi: t('observation.personalViewpoint'),
      })),
      query,
    ).map((point) => ({ ...point, kind: 'mirador' as const })),
    ...searchPoints(
      (points.data?.features ?? []).map(({ properties: { id, nom, municipi } }) => ({
        id,
        nom,
        municipi,
      })),
      query,
    ).map((point) => ({ ...point, kind: 'punt' as const })),
  ];
  return (
    <PointSheet
      visible
      searchPlaceholder
      title={t('plans.edit.pointSheet')}
      closeLabel={t('plans.new.close')}
      onClose={onClose}
      search={{ label: t('plans.edit.pointSearch'), value: query, onChange: setQuery }}
      status={
        points.isPending || miradors.isPending
          ? 'loading'
          : points.isError || miradors.isError
            ? 'error'
            : 'ok'
      }
      errorMessage={t('observation.placesError')}
      retryLabel={t('plans.new.retry')}
      retry={() => {
        void points.refetch();
        void miradors.refetch();
      }}
      emptyMessage={t('plans.edit.noPoints')}
      options={options.map((point, index) => ({
        id: `${point.kind}-${point.id}`,
        label: point.nom,
        hint: point.municipi,
        personal: point.kind === 'mirador',
        heading:
          index === 0 || options[index - 1]?.kind !== point.kind
            ? t(point.kind === 'mirador' ? 'observation.yourViewpoints' : 'observation.points')
            : undefined,
        selected: point.id === selected?.id && point.kind === selected.kind,
        onPress: () => onSelect(point),
      }))}
    />
  );
}
