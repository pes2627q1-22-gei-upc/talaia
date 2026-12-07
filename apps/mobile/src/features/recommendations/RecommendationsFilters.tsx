import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { radii, sizes } from '@/core/theme/tokens';
import { PressableScale } from '@/shared/ui/PressableScale';

import { AdjustSearchSheet } from '../explore/AdjustSearchSheet';

import { nearbyOrigin, type RecommendationParams } from './recommendationsModel';
import { useRecommendationsFiltersViewModel } from './useRecommendationsFiltersViewModel';

// Lliscadors, com al Figma (07). El color el posa `tintColor`, perquè canvia amb el tema.
const filtersIcon = {
  uri: `data:image/svg+xml;utf8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>',
  )}`,
};

function FiltersButton() {
  const styles = useStyles();
  const tint = useNightTint();
  const vm = useRecommendationsFiltersViewModel();
  return (
    <>
      <PressableScale onPress={vm.onPress} accessibilityLabel={vm.label} style={styles.button}>
        <Image source={filtersIcon} tintColor={tint} style={styles.icon} accessible={false} />
      </PressableScale>
      <AdjustSearchSheet adjust={vm.adjust} />
    </>
  );
}

/**
 * El botó «Filtres» de la capçalera dels resultats (pantalla 07). Només hi és amb una cerca de «Què
 * vols veure?»: la d'un fenomen i «A prop meu» no tenen nit ni hores per ajustar.
 */
export function RecommendationsFilters() {
  const params = useLocalSearchParams<RecommendationParams>();
  if (!params.objectiu || params.esdevenimentId || nearbyOrigin(params)) return null;
  return <FiltersButton />;
}

const useStyles = makeStyles(({ colors }) => ({
  button: {
    width: sizes.touch,
    height: sizes.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
  },
  icon: { width: sizes.icon, height: sizes.icon },
}));
