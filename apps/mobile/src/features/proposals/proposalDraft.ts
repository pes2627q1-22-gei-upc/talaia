import type { ProposalDraft } from './proposalModel';

/**
 * L'esborrany del formulari de «Proposa un punt» (TG-215): el nom, el municipi i la descripció, sense
 * el lloc. Viu fora de la pantalla perquè «Canvia el lloc» torna al mapa i desmunta el formulari: en
 * tocar un altre lloc i tornar a prémer «Proposa'l com a punt», el text hi continua. Es buida quan la
 * proposta s'envia.
 */
let saved: ProposalDraft | null = null;

export const proposalDraft = {
  /** L'últim esborrany amb algun text, o `null`. */
  load(): ProposalDraft | null {
    return saved;
  },
  save(draft: ProposalDraft): void {
    saved = Object.values(draft).some((value) => value !== '') ? { ...draft } : null;
  },
  /** En enviar-se la proposta; els tests el criden a l'`afterEach`. */
  clear(): void {
    saved = null;
  },
};
