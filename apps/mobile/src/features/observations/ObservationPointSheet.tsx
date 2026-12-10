import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useMapPointsQuery } from '@/features/map/mapRepository';
import { PointSheet } from '@/features/plans/PointSheet';
import { searchPoints, type PointOption } from '@/features/plans/planModel';

export function ObservationPointSheet({
  selectedId,
  onSelect,
  onClose,
}: {
  selectedId: string;
  onSelect: (point: PointOption) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const points = useMapPointsQuery();
  const options = searchPoints(
    (points.data?.features ?? []).map(({ properties: { id, nom, municipi } }) => ({
      id,
      nom,
      municipi,
    })),
    query,
  );
  return (
    <PointSheet
      visible
      searchPlaceholder
      title={t('plans.edit.pointSheet')}
      closeLabel={t('plans.new.close')}
      onClose={onClose}
      search={{ label: t('plans.edit.pointSearch'), value: query, onChange: setQuery }}
      status={points.isPending ? 'loading' : points.isError ? 'error' : 'ok'}
      errorMessage={t('plans.edit.pointsError')}
      retryLabel={t('plans.new.retry')}
      retry={() => void points.refetch()}
      emptyMessage={t('plans.edit.noPoints')}
      options={options.map((point) => ({
        id: point.id,
        label: point.nom,
        hint: point.municipi,
        selected: point.id === selectedId,
        onPress: () => onSelect(point),
      }))}
    />
  );
}
