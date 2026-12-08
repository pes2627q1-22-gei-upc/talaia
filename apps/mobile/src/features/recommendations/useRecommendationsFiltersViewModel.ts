import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { roundCoord, settingsFromParams } from '../explore/exploreModel';
import { useAdjustSearch } from '../explore/useAdjustSearch';

import type { RecommendationParams } from './recommendationsModel';

/**
 * «Filtres» dels resultats d'una cerca de «Què vols veure?»: obre «Ajusta la cerca» (07B) amb els
 * valors de la ruta i, en aplicar-los, els torna a la ruta (`router.setParams`), que refà la cerca.
 */
export function useRecommendationsFiltersViewModel() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<RecommendationParams>();
  const adjust = useAdjustSearch(settingsFromParams(params, new Date()), (settings, place) => {
    router.setParams({
      data: settings.night,
      desDe: String(settings.range.from),
      finsA: String(settings.range.to),
      tempsMaxim: String(settings.travel),
      // Si encara no se sap on és l'usuari, l'origen és el de la cerca.
      ...(place
        ? {
            lat: String(roundCoord(place.lat)),
            lon: String(roundCoord(place.lon)),
            lloc: place.name || undefined,
          }
        : {}),
    });
    return true;
  });
  return { label: t('explore.adjust.title'), onPress: adjust.open, adjust };
}
