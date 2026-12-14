import type { EfecteAvisRuta } from '@talaia/shared';

/** Claus i18n per als efectes de Mobilicat; els valors nous fan servir l'avís genèric. */
const EFFECT_KEYS = {
  NO_SERVICE: 'noService',
  REDUCED_SERVICE: 'reducedService',
  SIGNIFICANT_DELAYS: 'significantDelays',
  DETOUR: 'detour',
  ADDITIONAL_SERVICE: 'additionalService',
  MODIFIED_SERVICE: 'modifiedService',
  STOP_MOVED: 'stopMoved',
  ACCESSIBILITY_ISSUE: 'accessibilityIssue',
  NO_EFFECT: 'noEffect',
  OTHER_EFFECT: 'generic',
  UNKNOWN_EFFECT: 'generic',
} as const satisfies Record<EfecteAvisRuta, string>;

export function routeAlertEffectKey(effect: string) {
  const key = Object.prototype.hasOwnProperty.call(EFFECT_KEYS, effect)
    ? EFFECT_KEYS[effect as EfecteAvisRuta]
    : 'generic';
  return `point.routeAlertEffect.${key}` as const;
}
