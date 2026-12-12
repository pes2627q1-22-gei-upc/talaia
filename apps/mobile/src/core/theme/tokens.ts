import { Easing } from 'react-native-reanimated';

/**
 * Tokens de disseny de Talaia (tema fosc, «Nit catalana»).
 * Font de veritat: docs/design-system.md i els mockups de Figma.
 * Regla: cap pantalla escriu colors, mides o espaiats a mà.
 */
export const colors = {
  nit: '#0E1433',
  card: '#141B42',
  sheet: '#161D45',
  vel: '#1E2657',
  crep: '#28316B',
  linia: '#26306A',
  vora: '#333D7A',
  lluna: '#EEF0F7',
  boira: '#9AA3C7',
  far: '#FFB547',
  ubicacio: '#4B9FFF',
  ras: '#5FD4C4',
  jus: '#E3C58F',
  tap: '#E0708A',
  perill: '#FF7474',
  pedra: '#D9C4A0',
  fenomenEstels: '#DDD0B8',
  fenomenLluna: '#AEBDEB',
  fenomenSol: '#F6C56B',
  fenomenConjuncio: '#CCA6E6',
} as const;

/**
 * Degradats del Figma. Els seus colors només existeixen dins del degradat: no són tokens de color
 * i no es fan servir enlloc més.
 */
export const gradients = {
  /** Cel de la benvinguda (mockup 01), de dalt a baix. */
  cel: {
    colors: ['#0B1030', '#17205A', '#2F3680'],
    locations: [0, 0.58, 1],
  },
  pointMapFade: {
    colors: ['transparent', 'transparent', '#0E143333', colors.nit],
    locations: [0, 0.35, 0.7, 1],
  },
  /** Sota la barra d'estat: el contingut que puja no es barreja amb el rellotge. */
  statusScrim: {
    colors: [colors.nit, 'transparent'],
    locations: [0.55, 1],
  },
  /** Cel de la fitxa d'un esdeveniment (mockup 09) i l'horitzó fosc que el tanca per sota. */
  eventSky: {
    colors: ['#1C2560', '#0B1030'],
    locations: [0, 1],
  },
  eventHorizon: {
    colors: ['#06091A00', '#06091A'],
    locations: [0, 0.72],
  },
} as const;

/** Colors amb transparència del marcador i de l'atribució del mapa DOM. */
export const pointMapColors = {
  shadow: '#00000047',
  markerPulse: '#5FD4C4B8',
  markerGlow: '#5FD4C4B3',
  markerHalo: '#5FD4C42E',
} as const;

/**
 * Mode nit (ADR-0032): vermell sobre negre, perquè el blau i el verd trenquen l'adaptació de l'ull a
 * la foscor. Només el canal vermell i text ≥ 4,5:1 sobre totes les superfícies, comprovat a
 * `__tests__/palettes.test.ts` i `__tests__/contrast.test.ts`. Les pantalles no llegeixen aquestes
 * constants: fan servir `useTheme()` i `makeStyles()` (`theme.tsx`).
 */
export const colorsVermell = {
  nit: '#000000',
  card: '#0F0000',
  sheet: '#120000',
  vel: '#170000',
  crep: '#1C0000',
  linia: '#2E0000',
  vora: '#5A0000',
  lluna: '#FF0000',
  boira: '#F20000',
  far: '#FF0000',
  ubicacio: '#FF0000',
  ras: '#FF0000',
  jus: '#F80000',
  tap: '#F20000',
  perill: '#FF0000',
  pedra: '#F20000',
  fenomenEstels: '#F20000',
  fenomenLluna: '#F20000',
  fenomenSol: '#F20000',
  fenomenConjuncio: '#F20000',
} as const satisfies Record<ColorToken, string>;

export const gradientsVermell = {
  cel: { colors: ['#000000', '#0A0000', '#170000'], locations: gradients.cel.locations },
  pointMapFade: {
    colors: ['transparent', 'transparent', '#00000033', colorsVermell.nit],
    locations: gradients.pointMapFade.locations,
  },
  statusScrim: {
    colors: [colorsVermell.nit, 'transparent'],
    locations: gradients.statusScrim.locations,
  },
  eventSky: { colors: ['#1C0000', '#000000'], locations: gradients.eventSky.locations },
  eventHorizon: { colors: ['#00000000', '#000000'], locations: gradients.eventHorizon.locations },
} as const;

export const pointMapColorsVermell = {
  shadow: '#00000047',
  markerPulse: '#FF0000B8',
  markerGlow: '#FF0000B3',
  markerHalo: '#FF00002E',
} as const;

export const spacing = {
  /** Entre un títol i el seu subtítol. */
  xxs: 2,
  xs: 4,
  sm: 8,
  ms: 12,
  md: 16,
  ml: 20,
  lg: 24,
  xl: 32,
} as const;

export const radii = {
  sm: 10,
  /** Camps i controls de formulari: origen, franja horària, control segmentat (mockup 02). */
  field: 14,
  md: 16,
  lg: 20,
  pill: 999,
} as const;

/** Alçades fixes del Figma, la mida mínima de tacte (44 pt) i la de les icones. */
export const sizes = {
  button: 54,
  chip: 34,
  touch: 44,
  /** Vora ressaltada en `far`: l'opció triada del primer cop i la barra mentre el tutorial l'explica. */
  emphasisBorder: 1.5,
  /** Caixa de les icones (botons, files). */
  icon: 22,
  iconSmall: 16,
  /** «Què vols veure?» (mockup 02): targeta de la graella, la seva icona i les files del formulari. */
  goalCard: 81,
  goalIcon: 26,
  field: 46,
  /** Rànquing (mockup 03): columna de l'índex, nansa del full i punt de la llegenda. */
  rankIndex: 72,
  handleWidth: 36,
  handleHeight: 4,
  legendDot: 8,
  /** Fitxa del punt (mockup 05): mapa de capçalera i evolució horària. */
  pointMap: 300,
  hourlyChart: 64,
  hourlyColumn: 44,
  /** Amplada reservada al valor gran de la fitxa (evita retallar «87»). */
  pointIndex: 96,
  pointMarker: 66,
  /** Miniatura de la galeria de fotos de la fitxa (TG-219). */
  pointPhoto: 96,
  pointMarkerCore: 43,
  pointMarkerStem: 18,
  pointMarkerHalo: 10,
  /** Calendari: alçada de la fila i caixa de la data dels fenòmens. */
  calendarEvent: 82,
  calendarDateWidth: 46,
  calendarDateHeight: 54,
  /** Fitxa de l'esdeveniment (mockup 09): targeta del cel, el seu horitzó i l'anell del radiant. */
  eventSky: 106,
  eventHorizon: 28,
  eventRadiant: 34,
  /**
   * «Apunta al cel» (pantalla 24): el punt d'un astre, el disc de la Lluna, l'anell de l'objectiu
   * i l'amplada de l'etiqueta, centrada sota el punt.
   */
  skyDot: 8,
  skyMoon: 16,
  skyTargetRing: 64,
  skyLabelWidth: 160,
} as const;

/** Noms amb què `_layout.tsx` registra les fonts (`useFonts`). Cada pes és una família. */
export const fonts = {
  display: 'BigShouldersDisplay_800ExtraBold',
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  semibold: 'AtkinsonHyperlegibleNext_600SemiBold',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
  extrabold: 'AtkinsonHyperlegibleNext_800ExtraBold',
} as const;

/** Escala tipogràfica del Figma. Sense `fontWeight`: el pes ja és a la família. */
export const typography = {
  // The font's glyphs extend past a 62px line box at this size on native platforms.
  indexLg: { fontFamily: fonts.display, fontSize: 66, lineHeight: 76 },
  // Leave room for the display font's ascenders, as with indexLg, to avoid clipping on iOS.
  indexMd: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46 },
  display: { fontFamily: fonts.display, fontSize: 38, lineHeight: 40 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  heading: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  chip: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  hourlyIndex: { fontFamily: fonts.display, fontSize: 27, lineHeight: 30 },
  tag: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  link: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 17 },
  overline: {
    fontFamily: fonts.extrabold,
    fontSize: 10.5,
    lineHeight: 14,
    textTransform: 'uppercase',
  },
} as const;

/** El que cal afegir a dalt i a baix d'un enllaç de text (`link`) perquè faci 44 pt de tacte (RNF05). */
export const linkHitSlop = (sizes.touch - typography.link.lineHeight) / 2;

/** Moviment (docs/design-system.md). Valors inicials: s'ajusten al dispositiu. */
export const motion = {
  fast: 150,
  base: 250,
  slow: 400,
  spring: { damping: 18, stiffness: 180 },
  enter: Easing.out(Easing.cubic),
  exit: Easing.in(Easing.cubic),
  /**
   * Prémer: s'enfonsa de seguida (`in`) i torna amb un spring que s'assenta amb un rebot mínim
   * (relació d'amortiment ≈ 0,7). És el que fa que un botó es noti físic.
   */
  press: { scale: 0.96, in: 90, release: { damping: 19, stiffness: 320, mass: 0.6 } },
  /** Retard entre elements que entren en cascada. */
  stagger: 40,
  /** Sortida d'una pantalla amb coreografia (el salt a la velocitat de la llum de la benvinguda). */
  leave: 720,
} as const;

export type ColorToken = keyof typeof colors;
export type TypographyToken = keyof typeof typography;
