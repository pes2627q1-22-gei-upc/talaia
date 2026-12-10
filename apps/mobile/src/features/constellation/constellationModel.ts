import type { DireccioHoritzo } from '@talaia/shared';

/** Si l'usuari no dona la ubicació, la nit es calcula des del centre de Catalunya (prop de Solsona). */
export const CATALONIA_CENTRE = { lat: 41.8, lon: 1.6 };

const DIRECTIONS: readonly DireccioHoritzo[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** El punt cardinal més proper a un azimut (0 = nord, 90 = est), en vuit sectors de 45°. */
export function directionFromAzimuth(azimuth: number): DireccioHoritzo {
  const degrees = ((azimuth % 360) + 360) % 360;
  return DIRECTIONS[Math.round(degrees / 45) % DIRECTIONS.length]!;
}
