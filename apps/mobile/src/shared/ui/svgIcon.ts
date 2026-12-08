/**
 * Una icona SVG escrita al codi, com a `source` d'`expo-image`.
 *
 * Va en base64: a Android, `expo-image` descodifica tota `data:` URI com a base64, i una SVG
 * escrita com a text (`;utf8,`) no s'hi pinta (a iOS sí). Les icones fixes van millor en un fitxer
 * `.svg` a `assets/images`; això és per a les que es fan al codi.
 */
export function svgIcon(svg: string): { uri: string } {
  return { uri: `data:image/svg+xml;base64,${btoa(svg.trim())}` };
}
