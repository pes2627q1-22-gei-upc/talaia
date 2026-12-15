import type { ConstellacionsVisibles } from '@talaia/shared';
import request from 'supertest';

import { createApp } from '../app';
import { createConstellacionsService } from '../constellacions/constellacionsService';

/** Observatori del Montsec (Àger). */
const MONTSEC = { lat: '42.0244', lon: '0.7364' };

/** El rellotge fix de les proves: la nit que toca és la del 30/11/2026. */
const ARA = new Date('2026-11-30T20:00:00Z');

describe('GET /api/v1/constellacions/visibles', () => {
  const app = createApp({ constellacions: createConstellacionsService({ now: () => ARA }) });

  it('respon 200 amb les visibles de la nit, a la cel·la de 0,01°', async () => {
    const res = await request(app)
      .get('/api/v1/constellacions/visibles')
      .query({ ...MONTSEC, nit: '2026-11-30' });

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('private, max-age=3600');
    const body = res.body as ConstellacionsVisibles;
    expect(body).toMatchObject({ nit: '2026-11-30', lat: 42.02, lon: 0.74, alcadaMinima: 12 });
    const codis = body.constellacions.map((c) => c.codi);
    expect(codis).toEqual(expect.arrayContaining(['Ori', 'Per', 'Cas']));
    expect(codis).not.toContain('Cru');
    expect(body.constellacions[0]).toEqual({
      codi: expect.any(String),
      nomLlati: expect.any(String),
      alcadaMaxima: expect.any(Number),
      azimut: expect.any(Number),
      horaMaxima: expect.stringMatching(/Z$/),
      visibleDes: expect.stringMatching(/Z$/),
      visibleFins: expect.stringMatching(/Z$/),
      franges: expect.arrayContaining([{ des: expect.any(String), fins: expect.any(String) }]),
    });
  });

  it('sense `nit`, calcula la que toca', async () => {
    const res = await request(app).get('/api/v1/constellacions/visibles').query(MONTSEC);

    expect(res.status).toBe(200);
    expect((res.body as ConstellacionsVisibles).nit).toBe('2026-11-30');
  });

  it.each(['2026-11-28', '2027-12-02', '2100-12-31'])(
    'respon 400 si la nit %s és fora del marge (de la nit anterior a un any vista)',
    async (nit) => {
      const res = await request(app)
        .get('/api/v1/constellacions/visibles')
        .query({ ...MONTSEC, nit });

      expect(res.status).toBe(400);
      expect(res.body.error).toEqual({
        code: 'validation_error',
        message:
          'nit ha de ser entre el 2026-11-29 i el 2027-12-01 (de la nit anterior a un any vista)',
      });
    },
  );

  it.each(['2026-11-29', '2027-12-01'])('accepta la nit %s, a les vores del marge', async (nit) => {
    const res = await request(app)
      .get('/api/v1/constellacions/visibles')
      .query({ ...MONTSEC, nit });

    expect(res.status).toBe(200);
  });

  it.each([
    [{ lon: '0.7364' }, 'lat'],
    [{ lat: '42.0244' }, 'lon'],
    [{ ...MONTSEC, lat: 'nord' }, 'lat'],
    [{ ...MONTSEC, lon: '200' }, 'lon'],
    [{ ...MONTSEC, nit: '2026-02-30' }, 'nit'],
    [{ ...MONTSEC, nit: '1999-12-31' }, 'nit'],
  ])('respon 400 si la query %j és invàlida', async (query, camp) => {
    const res = await request(app).get('/api/v1/constellacions/visibles').query(query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_error');
    expect(res.body.error.message).toContain(camp);
  });

  it('respon 422 fora de Catalunya', async () => {
    const res = await request(app)
      .get('/api/v1/constellacions/visibles')
      .query({ lat: '40.4168', lon: '-3.7038' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('fora_de_catalunya');
  });

  it("surt a l'OpenAPI", async () => {
    const res = await request(app).get('/api/v1/openapi.json');

    expect(res.body.paths['/constellacions/visibles'].get.responses).toHaveProperty('422');
    expect(res.body.components.schemas).toHaveProperty('ConstellacionsVisibles');
  });
});

describe('createConstellacionsService', () => {
  it('sense nit, a les 05:00 locals agafa la que s’acaba i a les 07:00, la que ve', async () => {
    let ara = new Date('2026-12-01T04:00:00Z'); // 05:00 a Catalunya
    const service = createConstellacionsService({ now: () => ara });
    expect((await service.getVisibles({ lat: 42.0244, lon: 0.7364 })).nit).toBe('2026-11-30');
    ara = new Date('2026-12-01T06:00:00Z'); // 07:00
    expect((await service.getVisibles({ lat: 42.0244, lon: 0.7364 })).nit).toBe('2026-12-01');
  });

  it('dues consultes de la mateixa cel·la i nit tornen el mateix resultat desat', async () => {
    const service = createConstellacionsService({ now: () => ARA });
    const a = await service.getVisibles({ lat: 42.0244, lon: 0.7364, nit: '2026-11-30' });
    const b = await service.getVisibles({ lat: 42.0211, lon: 0.7391, nit: '2026-11-30' });
    expect(b).toBe(a);
  });
});
