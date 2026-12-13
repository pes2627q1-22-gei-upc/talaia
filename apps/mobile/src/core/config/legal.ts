import { Linking } from 'react-native';

/** Les pàgines legals de Talaia, publicades amb la web del projecte (`web/`, GitHub Pages). */
export const LEGAL_URLS = {
  terms: 'https://pes2627q1-22-gei-upc.github.io/talaia/condicions.html',
  privacy: 'https://pes2627q1-22-gei-upc.github.io/talaia/privacitat.html',
} as const;

/** Obre una pàgina legal al navegador; si no es pot obrir, no passa res. */
export function openLegal(page: keyof typeof LEGAL_URLS) {
  void Linking.openURL(LEGAL_URLS[page]).catch(() => undefined);
}
