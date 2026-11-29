import { createDb } from '@talaia/db';
import { createEsdevenimentsAdminRepository } from '../esdevenimentsAdminRepository';
import { createEsdevenimentsRepository } from '../esdevenimentsRepository';
import type { EsdevenimentAdminNou } from '@talaia/shared';

// Només s'executa amb una base de prova aïllada preparada explícitament.
const dbUrl = process.env.TG198_TEST_DATABASE_URL;
const integration = dbUrl ? describe : describe.skip;
integration('calendari administratiu amb PostgreSQL', () => {
  const db = createDb(dbUrl ?? 'postgresql://invalid');
  const repo = createEsdevenimentsAdminRepository(db);
  const text = { notaVisibilitat: 'Visible', consellObservacio: 'Cel fosc' };
  const nou: EsdevenimentAdminNou = {
    codi: `tg198-integracio-${Date.now()}`,
    fenomenCodi: 'perseids',
    fontCodi: 'imo-2027',
    metodeCalcul: null,
    referenciaFont: null,
    inici: '2027-08-01T00:00:00Z',
    fi: '2027-08-15T00:00:00Z',
    maxim: '2027-08-12T00:00:00Z',
    precisio: { inici: 'dia', fi: 'dia', maxim: 'dia' },
    rellevancia: 'principal',
    dificultatObservacio: 'baixa',
    zhr: { valor: 50, qualificador: 'estimat' },
    radiantMaxim: { ascensioRectaGraus: 42, declinacioGraus: 33 },
    textos: { ca: text, es: text, en: text },
    publicat: true,
  };
  afterAll(async () => {
    await db.destroy();
  });
  it('ofereix les opcions existents i rebutja referències o dades incompatibles', async () => {
    const opcions = await repo.options();
    expect(opcions.fenomens).toEqual(
      expect.arrayContaining([expect.objectContaining({ codi: 'perseids' })]),
    );
    expect(opcions.fonts).toEqual(
      expect.arrayContaining([expect.objectContaining({ codi: 'imo-2027' })]),
    );
    expect(opcions.metodesCalcul.length).toBeGreaterThan(0);
    expect(await repo.find('tg198-inexistent')).toBeUndefined();
    expect(await repo.update('tg198-inexistent', { publicat: false })).toBeUndefined();
    await expect(repo.create({ ...nou, fenomenCodi: 'inexistent' })).rejects.toMatchObject({
      code: 'phenomenon_not_found',
    });
    await expect(repo.create({ ...nou, fenomenCodi: 'lluna-plena' })).rejects.toMatchObject({
      code: 'validation_error',
    });
    await expect(repo.create({ ...nou, metodeCalcul: 'inexistent' })).rejects.toMatchObject({
      code: 'method_not_found',
    });
  });
  it('permet retirar i restaurar les ocurrències inicials sense perdre les dades', async () => {
    const inicials = (await repo.list()).filter((e) => !e.codi.startsWith('tg198-'));
    expect(inicials.length).toBeGreaterThan(0);
    for (const actual of inicials) {
      const canviat = await repo.update(actual.codi, { publicat: !actual.publicat });
      expect(canviat?.publicat).toBe(!actual.publicat);
      await repo.update(actual.codi, { publicat: actual.publicat });
    }
  });
  it('crea, edita i retira sense perdre els camps JSON i rebutja un interval incoherent', async () => {
    expect(await repo.create(nou)).toMatchObject({
      codi: nou.codi,
      textos: nou.textos,
      radiantMaxim: nou.radiantMaxim,
    });
    expect(await repo.create(nou)).toBeUndefined();
    expect(await repo.update(nou.codi, { publicat: false })).toMatchObject({
      publicat: false,
      textos: nou.textos,
    });
    const publicRepo = createEsdevenimentsRepository(db);
    expect(await publicRepo.findPublicById(nou.codi)).toBeUndefined();
    await expect(repo.update(nou.codi, { fi: '2027-07-01T00:00:00Z' })).rejects.toThrow();
    await expect(repo.update(nou.codi, { textos: { ca: text } })).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(await repo.find(nou.codi)).toMatchObject({
      publicat: false,
      fi: '2027-08-15T00:00:00.000Z',
    });
    expect(await repo.update(nou.codi, { publicat: true })).toMatchObject({ publicat: true });
    expect(await publicRepo.findPublicById(nou.codi)).toBeDefined();
    await expect(repo.update(nou.codi, { fontCodi: 'font-inexistent' })).rejects.toMatchObject({
      code: 'source_not_found',
    });
    expect(await repo.find(nou.codi)).toMatchObject({ fontCodi: 'imo-2027' });
  });
});
