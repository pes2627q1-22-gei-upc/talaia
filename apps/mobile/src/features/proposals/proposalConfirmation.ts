/**
 * «Proposta enviada» (TG-215): el formulari la deixa en enviar-se i el mapa la llegeix en tornar a
 * tenir el focus. Només es llegeix una vegada (`consume`), perquè no torni a sortir cada cop que el
 * mapa recupera el focus. No hi va res més: ni el punt ni les dades del formulari.
 *
 * Un paràmetre a la ruta del mapa (`dismissTo` amb `?proposta=enviada`) quedaria a la ruta i
 * s'hauria de netejar a mà, i el mapa ja llegeix els seus paràmetres per al rànquing.
 */
let pending = false;

export const proposalConfirmation = {
  notify(): void {
    pending = true;
  },
  /** `true` si hi havia una confirmació per ensenyar; ja no hi és. */
  consume(): boolean {
    const was = pending;
    pending = false;
    return was;
  },
  /** Per als tests: cada suite que el fa servir el crida a l'`afterEach`. */
  reset(): void {
    pending = false;
  },
};
