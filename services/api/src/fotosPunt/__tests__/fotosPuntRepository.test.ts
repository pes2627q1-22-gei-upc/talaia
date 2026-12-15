import { fakeDb } from '../../testing/fakeDb';
import { createFotosPuntRepository } from '../fotosPuntRepository';

const PERFIL = '5e2d7c41-8b3a-4f6e-9d1c-0a2b3c4d5e6f';
const PUNT = '6f1c2b7e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const ABANS_DE = new Date('2026-11-29T10:00:00.000Z');
const FOTO = { id: 'foto-1', path: `${PUNT}/foto-1.jpg` };

describe('createFotosPuntRepository.addFoto', () => {
  it('bloqueja el perfil, comprova el punt i fa servir la primera posició lliure', async () => {
    const { db, queries } = fakeDb([
      [{ id: PERFIL }], // el perfil, bloquejat
      [{ id: PUNT }], // el punt publicat
      [], // purga
      [{ ordre: 0 }, { ordre: 2 }], // posicions ocupades
      [{ total: '19' }], // pendents del perfil
      [], // insert
    ]);
    const result = await createFotosPuntRepository(db).addFoto(PERFIL, PUNT, FOTO, ABANS_DE);

    expect(result).toEqual({ ok: true, foto: { ...FOTO, ordre: 1 } });
    expect(queries[0]?.sql).toMatch(/from "perfils" .* for update$/);
    expect(queries[1]?.sql).toContain('"estat" = $2');
    expect(queries[1]?.parameters).toEqual([PUNT, 'PUBLICAT']);

    // Només les pròpies, pendents, sense fitxer i d'abans del límit.
    const purga = queries[2]!;
    expect(purga.sql).toMatch(/^delete from "fotos_punt" as "f"/);
    expect(purga.sql).toContain(
      'not exists (select 1 from storage.objects o where o.bucket_id = $5 and o.name = f.path)',
    );
    expect(purga.parameters).toEqual([PERFIL, PUNT, 'PENDENT', ABANS_DE, 'fotos-punts']);

    expect(queries[3]?.parameters).toEqual([PERFIL, PUNT]);
    // Les pendents del perfil a tots els punts, sense les que ja no es poden pujar.
    expect(queries[4]?.sql).toContain('"f"."estat" = $2');
    expect(queries[4]?.sql).toContain('or "f"."data_creacio" >= $4');
    expect(queries[4]?.parameters).toEqual([PERFIL, 'PENDENT', 'fotos-punts', ABANS_DE]);
    expect(queries[5]?.sql).toMatch(/^insert into "fotos_punt"/);
    expect(queries[5]?.parameters).toEqual(['foto-1', PUNT, PERFIL, 1, FOTO.path]);
  });

  it('punt_not_found si el punt no és publicat, sense desar res', async () => {
    const { db, queries } = fakeDb([[{ id: PERFIL }], []]);
    await expect(
      createFotosPuntRepository(db).addFoto(PERFIL, PUNT, FOTO, ABANS_DE),
    ).resolves.toEqual({ ok: false, reason: 'punt_not_found' });
    expect(queries).toHaveLength(2);
  });

  it('limit amb les 5 posicions ocupades', async () => {
    const { db, queries } = fakeDb([
      [{ id: PERFIL }],
      [{ id: PUNT }],
      [],
      [0, 1, 2, 3, 4].map((ordre) => ({ ordre })),
    ]);
    await expect(
      createFotosPuntRepository(db).addFoto(PERFIL, PUNT, FOTO, ABANS_DE),
    ).resolves.toEqual({ ok: false, reason: 'limit' });
    expect(queries.some((q) => q.sql.startsWith('insert'))).toBe(false);
  });

  it('pending_limit amb 20 fotos pendents entre tots els punts', async () => {
    const { db, queries } = fakeDb([[{ id: PERFIL }], [{ id: PUNT }], [], [], [{ total: '20' }]]);
    await expect(
      createFotosPuntRepository(db).addFoto(PERFIL, PUNT, FOTO, ABANS_DE),
    ).resolves.toEqual({ ok: false, reason: 'pending_limit' });
    expect(queries.some((q) => q.sql.startsWith('insert'))).toBe(false);
  });
});

describe('createFotosPuntRepository.listAprovades', () => {
  it('només les aprovades amb fitxer d’un punt publicat, de la més nova a la més antiga', async () => {
    const fila = { id: 'foto-1', path: FOTO.path, dataCreacio: ABANS_DE };
    const { db, queries } = fakeDb([[{ id: PUNT }], [fila]]);

    await expect(createFotosPuntRepository(db).listAprovades(PUNT, 50)).resolves.toEqual([fila]);
    expect(queries[0]?.parameters).toEqual([PUNT, 'PUBLICAT']);
    const fotos = queries[1]!;
    // Ni PENDENT ni REBUTJADA, i només si el fitxer és al bucket.
    expect(fotos.sql).toContain('"f"."estat" = $2');
    expect(fotos.sql).toContain(
      'exists (select 1 from storage.objects o where o.bucket_id = $3 and o.name = f.path)',
    );
    expect(fotos.sql).toMatch(/order by "f"\."data_creacio" desc, "f"\."id" limit \$4$/);
    expect(fotos.parameters).toEqual([PUNT, 'APROVADA', 'fotos-punts', 50]);
  });

  it('null si el punt no és publicat, sense llegir les fotos', async () => {
    const { db, queries } = fakeDb([[]]);
    await expect(createFotosPuntRepository(db).listAprovades(PUNT, 50)).resolves.toBeNull();
    expect(queries).toHaveLength(1);
  });
});
