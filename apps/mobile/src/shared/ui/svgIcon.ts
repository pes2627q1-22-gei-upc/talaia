/**
 * Una icona SVG escrita al codi, com a `source` d'`expo-image`.
 *
 * Va en base64: a Android, `expo-image` descodifica tota `data:` URI com a base64, i una SVG
 * escrita com a text (`;utf8,`) no s'hi pinta (a iOS sí). Les icones fixes van millor en un fitxer
 * `.svg` a `assets/images`; això és per a les que es fan al codi.
 */
export function svgIcon(svg: string): { uri: string } {
  // `btoa` només accepta Latin-1: primer, el text a UTF-8 (un `·` o una `’` en un `<title>`).
  const bytes = new TextEncoder().encode(svg.trim());
  return { uri: `data:image/svg+xml;base64,${btoa(String.fromCharCode(...bytes))}` };
}
