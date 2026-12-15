import type { IndexHora } from '@talaia/shared';

import { fakeDb } from '../../testing/fakeDb';
import { createKyselyIndexRepository } from '../repository';

const HORA = '2026-11-20T22:00:00.000Z';

describe('repositori de l’índex amb Kysely (TG-184, ADR-0038)', () => {
  it('desa la versió i si la humitat és corregida, amb els valors per defecte de la v1', async () => {
    const { db, queries } = fakeDb();
    const v2: IndexHora = {
      hora: HORA,
      valor: 86,
      franja: 'ras',
      factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1, humitat: 0.7 },
      foscorEstimada: false,
      versio: 2,
      humitatCorregida: true,
    };
    const v1: IndexHora = {
      ...v2,
      hora: '2026-11-20T23:00:00.000Z',
      versio: undefined,
      humitatCorregida: undefined,
    };

    await createKyselyIndexRepository(db).desaIndexs('p1', [v2, v1]);

    expect(queries[0]?.sql).toContain('"versio"');
    expect(queries[0]?.sql).toContain('"humitat_corregida"');
    // Per fila: punt, hora, valor, franja, factors, foscor_estimada, versio, humitat_corregida.
    expect(queries[0]?.parameters).toEqual(expect.arrayContaining([2, true, 1, false]));
  });

  it('indexsDe torna la versió i la humitat corregida de cada hora', async () => {
    const { db } = fakeDb([
      {
        hora: new Date(HORA),
        valor: 86,
        franja: 'ras',
        factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1, humitat: 0.7 },
        foscor_estimada: false,
        versio: 2,
        humitat_corregida: true,
      },
    ]);

    const hores = await createKyselyIndexRepository(db).indexsDe('p1');

    expect(hores).toEqual([
      {
        hora: HORA,
        valor: 86,
        franja: 'ras',
        factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1, humitat: 0.7 },
        foscorEstimada: false,
        versio: 2,
        humitatCorregida: true,
      },
    ]);
  });
});

describe('repositori de l’índex amb Kysely: objectius (TG-272, ADR-0041)', () => {
  it('desaIndexs desa el cel estrellat i substitueix per punt, objectiu i hora', async () => {
    const { db, queries } = fakeDb();
    const fila: IndexHora = {
      hora: HORA,
      valor: 86,
      franja: 'ras',
      factors: { nuvols: 1, sol: 1, foscor: 1, lluna: 1, humitat: 1 },
      foscorEstimada: false,
      versio: 2,
    };

    await createKyselyIndexRepository(db).desaIndexs('p1', [fila]);

    expect(queries[0]?.sql).toContain('on conflict ("punt_id", "objectiu", "hora") do update');
    expect(queries[0]?.parameters).toContain('cel_estrellat');
  });

  it('desaIndexsObjectius desa cada objectiu amb els seus factors', async () => {
    const { db, queries } = fakeDb();

    await createKyselyIndexRepository(db).desaIndexsObjectius('p1', [
      {
        objectiu: 'posta_sol',
        hora: HORA,
        valor: 50,
        franja: 'jus',
        factors: { nuvols: 1, condicio: 1, qualitat: 0.5, humitat: 1, horitzo: 0.5 },
        foscorEstimada: false,
      },
      {
        objectiu: 'via_lactia',
        hora: HORA,
        valor: 90,
        franja: 'ras',
        factors: { nuvols: 1, condicio: 1, qualitat: 1, humitat: 0.9 },
        foscorEstimada: false,
        humitatCorregida: true,
      },
    ]);

    expect(queries[0]?.sql).toContain('on conflict ("punt_id", "objectiu", "hora") do update');
    expect(queries[0]?.parameters).toEqual(
      expect.arrayContaining(['posta_sol', 'via_lactia', 50, 90, true]),
    );
  });

  it('desaIndexsObjectius sense files no fa cap consulta', async () => {
    const { db, queries } = fakeDb();
    await createKyselyIndexRepository(db).desaIndexsObjectius('p1', []);
    expect(queries).toHaveLength(0);
  });

  it('indexsDe només llegeix el cel estrellat', async () => {
    const { db, queries } = fakeDb();
    await createKyselyIndexRepository(db).indexsDe('p1');
    expect(queries[0]?.sql).toContain('"objectiu" = $2');
    expect(queries[0]?.parameters).toEqual(['p1', 'cel_estrellat']);
  });

  it('indexsObjectiuDe llegeix les files d’un objectiu', async () => {
    const { db, queries } = fakeDb([
      {
        objectiu: 'constellacions',
        hora: new Date(HORA),
        valor: 70,
        franja: 'ras',
        factors: { nuvols: 1, condicio: 1, qualitat: 0.7, humitat: 1 },
        foscor_estimada: true,
      },
    ]);

    const files = await createKyselyIndexRepository(db).indexsObjectiuDe('p1', 'constellacions');

    expect(queries[0]?.parameters).toEqual(['p1', 'constellacions']);
    expect(files).toEqual([
      {
        objectiu: 'constellacions',
        hora: HORA,
        valor: 70,
        franja: 'ras',
        factors: { nuvols: 1, condicio: 1, qualitat: 0.7, humitat: 1 },
        foscorEstimada: true,
      },
    ]);
  });
});
