import type { XatPlaRepository } from '../xatPlaRepository';
import { ALFABET_CODI, CODI_PLA, createXatPlaService, generaCodi } from '../xatPlaService';

const PERFIL = 'aaaaaaaa-0000-4000-8000-000000000001';
const PLA = 'cccccccc-0000-4000-8000-000000000001';

function repository(overrides: Partial<XatPlaRepository> = {}): jest.Mocked<XatPlaRepository> {
  return {
    rol: jest.fn(async () => 'creador' as const),
    codi: jest.fn(async () => 'K7QM4XPA'),
    unirSe: jest.fn(async () => ({ ok: true, plaId: PLA, rol: 'participant', nou: true }) as const),
    participants: jest.fn(async () => []),
    missatges: jest.fn(async () => []),
    creaMissatge: jest.fn(async () => undefined),
    ...overrides,
  } as jest.Mocked<XatPlaRepository>;
}

describe('generaCodi', () => {
  it('fa codis de 8 caràcters de l’alfabet sense confusions, que passen el check de la migració', () => {
    const codis = Array.from({ length: 500 }, generaCodi);
    for (const codi of codis) expect(codi).toMatch(CODI_PLA);
    expect(new Set(codis).size).toBe(codis.length);
    expect(ALFABET_CODI).toHaveLength(31);
    expect([...ALFABET_CODI].every((c) => CODI_PLA.test(c.repeat(8)))).toBe(true);
  });
});

describe('xatPlaService', () => {
  it('passa un generador de codis al repositori, amb el perfil del JWT', async () => {
    const repo = repository();
    await createXatPlaService(repo).codi(PERFIL, PLA);
    expect(repo.codi).toHaveBeenCalledWith(PERFIL, PLA, generaCodi);
  });

  it('si el pla desapareix després de comprovar-ne l’accés, 404 plan_not_found', async () => {
    const service = createXatPlaService(repository({ codi: jest.fn(async () => undefined) }));
    await expect(service.codi(PERFIL, PLA)).rejects.toMatchObject({
      status: 404,
      code: 'plan_not_found',
    });
    await expect(service.participants(PERFIL, PLA)).rejects.toMatchObject({
      status: 404,
      code: 'plan_not_found',
    });
  });

  it('un error de la base de dades és un 503 database_unavailable, també a la comprovació d’accés', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const falla = jest.fn(async () => {
      throw new Error('connection refused');
    });
    const service = createXatPlaService(
      repository({
        codi: falla,
        unirSe: falla,
        participants: falla,
        missatges: falla,
        creaMissatge: falla,
      }),
    );
    const senseAcces = createXatPlaService(repository({ rol: falla }));
    for (const crida of [
      service.codi(PERFIL, PLA),
      service.unirSe(PERFIL, 'K7QM4XPA'),
      service.participants(PERFIL, PLA),
      service.missatges(PERFIL, PLA),
      service.envia(PERFIL, PLA, 'Hola'),
      senseAcces.missatges(PERFIL, PLA),
    ]) {
      await expect(crida).rejects.toMatchObject({ status: 503, code: 'database_unavailable' });
    }
    error.mockRestore();
  });
});
