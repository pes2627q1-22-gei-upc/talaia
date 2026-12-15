import { Image } from 'expo-image';
import { View } from 'react-native';

import { useTheme } from '@/core/theme/theme';
import { sizes } from '@/core/theme/tokens';
import { svgIcon } from '@/shared/ui/svgIcon';

const icons: Record<string, number> = {
  telescopi: require('@/assets/images/achievements/telescope.svg'),
  bruixola: require('@/assets/images/achievements/compass.svg'),
  punt: require('@/assets/images/explora/ubicacio.svg'),
  colleccio: require('@/assets/images/achievements/book.svg'),
  cel: require('@/assets/images/point/sparkle.svg'),
  nit: require('@/assets/images/point/moon.svg'),
  estacions: require('@/assets/images/explora/sortida-sol.svg'),
  rastre: require('@/assets/images/calendar/pluja-estels.svg'),
  coet: require('@/assets/images/achievements/rocket.svg'),
  asteroide: require('@/assets/images/achievements/asteroid.svg'),
  lluna: require('@/assets/images/point/moon.svg'),
  superlluna: require('@/assets/images/calendar/superlluna.svg'),
  sol: require('@/assets/images/point/sun.svg'),
  eclipsi: require('@/assets/images/calendar/eclipsi-solar.svg'),
  eclipsi_solar: require('@/assets/images/calendar/eclipsi-solar.svg'),
  eclipsi_llunar: require('@/assets/images/calendar/eclipsi-llunar.svg'),
  estel_fugac: require('@/assets/images/calendar/pluja-estels.svg'),
  estels: require('@/assets/images/explora/cel-estrellat.svg'),
  estrelles: require('@/assets/images/explora/cel-estrellat.svg'),
  conjuncio: require('@/assets/images/calendar/conjuncio.svg'),
  calendari: require('@/assets/images/plans/calendari.svg'),
  ubicacio: require('@/assets/images/explora/ubicacio.svg'),
};
const defaultIcon = require('@/assets/images/point/sparkle.svg');

/** Anell del PDF: progrés actual cap a l'objectiu; completat conserva l'anell sencer. */
export function AchievementIcon({
  name,
  progress,
  completed = false,
  size = sizes.button,
}: {
  name: string;
  progress?: number;
  completed?: boolean;
  size?: number;
}) {
  const { colors } = useTheme();
  const ratio = completed ? 1 : Math.min(1, Math.max(0, progress ?? 1));
  const showRing = progress !== undefined || completed;
  const circumference = 2 * Math.PI * 29;
  const ring = svgIcon(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="${progress === undefined ? colors.crep : colors.vel}" stroke="${showRing ? colors.vora : colors.crep}" stroke-width="3"/><circle cx="32" cy="32" r="29" fill="none" stroke="${showRing ? colors.far : colors.crep}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${ratio * circumference} ${circumference}" transform="rotate(-90 32 32)"/>${completed ? `<circle cx="53" cy="53" r="8" fill="${colors.far}"/><path d="m49 53 3 3 5-6" fill="none" stroke="${colors.nit}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}</svg>`,
  );
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Image
        source={ring}
        style={{ position: 'absolute', width: size, height: size }}
        accessible={false}
      />
      <Image
        source={icons[name] ?? defaultIcon}
        tintColor={colors.lluna}
        style={{ width: size * 0.42, height: size * 0.42 }}
        accessible={false}
      />
    </View>
  );
}
