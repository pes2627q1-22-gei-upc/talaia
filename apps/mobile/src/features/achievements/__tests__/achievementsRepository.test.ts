import type { FamiliaTrofeu, InsigniesResposta } from '@talaia/shared';

import { apiGet } from '@/core/api/httpClient';

import { achievementCount, achievementsRepository } from '../achievementsRepository';

jest.mock('@/core/api/httpClient', () => ({ apiGet: jest.fn() }));

it('consulta els catàlegs privats en l’idioma sol·licitat', async () => {
  const signal = new AbortController().signal;
  jest.mocked(apiGet).mockResolvedValueOnce([]).mockResolvedValueOnce({});

  await achievementsRepository.trophies('es', signal);
  await achievementsRepository.badges('en', signal);

  expect(apiGet).toHaveBeenNthCalledWith(1, '/trofeus', undefined, {
    signal,
    headers: { 'Accept-Language': 'es' },
  });
  expect(apiGet).toHaveBeenNthCalledWith(2, '/insignies', undefined, {
    signal,
    headers: { 'Accept-Language': 'en' },
  });
});

it('compta els nivells històrics i els tipus descoberts, no les edicions', () => {
  const trophies = [
    { nivellAssolit: 3, progres: 2 },
    { nivellAssolit: 0, progres: 0 },
    { nivellAssolit: 2, progres: 10 },
  ] as FamiliaTrofeu[];
  const badges = { descobertes: 2, insignies: [{ edicions: [2026, 2027] }] } as InsigniesResposta;

  expect(achievementCount(trophies, badges)).toBe(7);
});
