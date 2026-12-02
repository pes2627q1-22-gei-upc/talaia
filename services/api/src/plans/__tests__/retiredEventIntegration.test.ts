import { randomUUID } from 'node:crypto';
import { createDb } from '@talaia/db';
import { sql } from 'kysely';
import { createPlansRepository } from '../plansRepository';
import { createPlansService } from '../plansService';

const url = process.env.TG198_TEST_DATABASE_URL;
const integration = url ? describe : describe.skip;
integration('plans amb un esdeveniment retirat a PostgreSQL aïllat', () => {
  const db = createDb(url ?? 'postgresql://invalid');
  const repo = createPlansRepository(db);
  const perfil = randomUUID();
  const altrePerfil = randomUUID();
  const punt = randomUUID();
  const pla = randomUUID();
  const event = `tg198-pla-${Date.now()}`;
  const altreEvent = `${event}-altre`;
  const inici = '2028-08-12T21:00:00.000Z';
  afterAll(async () => {
    await db.destroy();
  });
  it('conserva el vincle, permet editar i rebutja noves associacions', async () => {
    await sql`insert into public.perfils(id) values (${perfil}), (${altrePerfil})`.execute(db);
    await sql`insert into public.punts_observacio(id,nom,municipi,estat) values (${punt}, 'Punt', 'Àger', 'PUBLICAT')`.execute(
      db,
    );
    await sql`insert into public.esdeveniments_astronomics(codi,fenomen_codi,font_codi,inici,fi,maxim,precisio,rellevant_catalunya,rellevancia,dificultat_observacio,textos,publicat)
      select ${event},fenomen_codi,font_codi,inici,fi,maxim,precisio,rellevant_catalunya,rellevancia,dificultat_observacio,textos,false
      from public.esdeveniments_astronomics where codi = 'draconids-2026'`.execute(db);
    await sql`insert into public.esdeveniments_astronomics(codi,fenomen_codi,font_codi,inici,fi,maxim,precisio,rellevant_catalunya,rellevancia,dificultat_observacio,textos,publicat)
      select ${altreEvent},fenomen_codi,font_codi,inici,fi,maxim,precisio,rellevant_catalunya,rellevancia,dificultat_observacio,textos,false
      from public.esdeveniments_astronomics where codi = 'draconids-2026'`.execute(db);
    await sql`insert into public.plans(id,perfil_id,punt_id,esdeveniment_id,data_hora_inici) values (${pla},${perfil},${punt},${event},${inici})`.execute(
      db,
    );
    const service = createPlansService(repo, { now: () => new Date('2027-01-01T00:00:00Z') });
    expect(await service.get(perfil, pla, 'es')).toMatchObject({
      esdevenimentId: event,
      esdeveniment: { nom: 'Dracónidas', publicat: false },
    });
    expect(
      await service.update(perfil, pla, { notes: 'Termo', dataHoraInici: '2028-08-13T21:00:00Z' }),
    ).toMatchObject({ esdevenimentId: event, notes: 'Termo' });
    await expect(
      service.create(altrePerfil, { puntId: punt, dataHoraInici: inici, esdevenimentId: event }),
    ).rejects.toMatchObject({ code: 'event_not_found' });
    await expect(service.update(perfil, pla, { esdevenimentId: altreEvent })).rejects.toMatchObject(
      { code: 'event_not_found' },
    );
    await expect(service.get(altrePerfil, pla)).rejects.toMatchObject({ code: 'plan_not_found' });
  });
});
