import type { PuntProposat, PuntProposatNou } from '@talaia/shared';

import { apiPost } from '@/core/api/httpClient';

/** Propostes de punts de l'usuari autenticat (`POST /api/v1/punts`, TG-214). */
export const proposalsRepository = {
  /** Queda `PENDENT`: no surt enlloc fins que un moderador l'aprova. */
  create(proposal: PuntProposatNou): Promise<PuntProposat> {
    return apiPost<PuntProposat>('/punts', proposal);
  },
};
