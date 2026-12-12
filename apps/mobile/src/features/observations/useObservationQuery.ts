import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useAuthViewModel } from '@/features/auth/useAuthViewModel';

import { OBSERVATIONS_KEY } from './observationKeys';
import { observationsRepository } from './observationsRepository';

/** El detall d'una observació, compartit per la fitxa i el formulari d'edició. */
export function useObservationQuery(id: string) {
  const { i18n } = useTranslation();
  const { user } = useAuthViewModel();
  return useQuery({
    queryKey: [...OBSERVATIONS_KEY, 'detail', user?.id, i18n.resolvedLanguage, id],
    queryFn: ({ signal }) => observationsRepository.detail(id, signal),
    enabled: !!user && !!id,
  });
}
