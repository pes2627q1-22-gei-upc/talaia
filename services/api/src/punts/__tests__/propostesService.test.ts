import type { PuntProposatNou } from '@talaia/shared';

import { ApiError } from '../../middleware/errors';
import type { PropostesRepository } from '../propostesRepository';
import { createPropostesService } from '../propostesService';

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const MOLA: PuntProposatNou = {
  nom: 'Mirador de la Mola',
  municipi: 'Matadepera',
  descripcio: 'Esplanada.',
  lat: 41.6422,
  lon: 2.0187,
};
const PUNT = {
  id: 'p1',
  ...MOLA,
  estat: 'PENDENT' as const,
  dataCreacio: '2026-11-29T10:00:00.000Z',
};

const repositori = (create: PropostesRepository['create']) => ({ create: jest.fn(create) });

describe('propostesService.create', () => {
  it('crea la proposta amb el perfil que rep (el del JWT)', async () => {
    const repo = repositori(async () => ({ ok: true, punt: PUNT }));
    await expect(createPropostesService(repo).create(PERFIL, MOLA)).resolves.toEqual(PUNT);
    expect(repo.create).toHaveBeenCalledWith(PERFIL, MOLA);
  });

  it.each([
    ['Andorra', 42.5063, 1.5218],
    ['Perpinyà', 42.6986, 2.8956],
    ['el mar davant de Barcelona', 41.3, 2.5],
  ])('422 fora_de_catalunya: %s, sense tocar la base de dades', async (_lloc, lat, lon) => {
    const repo = repositori(async () => ({ ok: true, punt: PUNT }));
    await expect(
      createPropostesService(repo).create(PERFIL, { ...MOLA, lat, lon }),
    ).rejects.toMatchObject({ status: 422, code: 'fora_de_catalunya' });
    expect(repo.create).not.toHaveBeenCalled();
  });

  it.each([
    ['limit', 'proposal_limit_reached'],
    ['duplicate', 'proposal_already_exists'],
  ] as const)('%s → 409 %s', async (reason, code) => {
    const repo = repositori(async () => ({ ok: false, reason }));
    await expect(createPropostesService(repo).create(PERFIL, MOLA)).rejects.toMatchObject({
      status: 409,
      code,
    });
  });

  it('un error inesperat de la base de dades es propaga tal qual (500), no és un 503', async () => {
    const err = new Error('connection terminated');
    const repo = repositori(async () => {
      throw err;
    });
    const promesa = createPropostesService(repo).create(PERFIL, MOLA);
    await expect(promesa).rejects.toBe(err);
    await expect(promesa).rejects.not.toBeInstanceOf(ApiError);
  });
});
