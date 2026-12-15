import request from 'supertest';
import { createApp } from '../app';
import { createCatalegConstellacionsService } from '../catalegConstellacions/constellacionsService';
import type { ConstellacionsRepository } from '../catalegConstellacions/constellacionsRepository';
import { createConstellacionsService } from '../constellacions/constellacionsService';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const fontCa = {
  titol: 'Font catalana',
  autoria: 'Autors',
  url: 'https://example.com/ca',
  llicencia: 'CC BY-SA 4.0',
  urlLlicencia: 'https://creativecommons.org/licenses/by-sa/4.0/',
  canvis: 'Adaptació',
};
const fontEn = { ...fontCa, titol: 'English source', url: 'https://example.com/en' };
const row = {
  codi: 'UMa',
  textos: {
    ca: { nom: 'Óssa Major', descripcio: 'Text català', font: fontCa },
    es: { nom: 'Osa Mayor' },
    en: { nom: 'Great Bear', descripcio: 'English text', font: fontEn },
  },
};
const repository: ConstellacionsRepository = {
  list: async () => [row],
  find: async (code) => (code === row.codi ? row : undefined),
};
const app = createApp({ catalegConstellacions: createCatalegConstellacionsService(repository) });

test('llista els noms localitzats i varia segons idioma', async () => {
  const response = await request(app).get('/api/v1/constellacions').set('Accept-Language', 'es');
  expect(response.status).toBe(200);
  expect(response.headers.vary).toContain('Accept-Language');
  expect(response.body).toEqual([{ codi: 'UMa', nom: 'Osa Mayor' }]);
});

test('la fitxa aplica reserva per camp i preserva majúscules', async () => {
  const response = await request(app)
    .get('/api/v1/constellacions/UMa')
    .set('Accept-Language', 'es');
  expect(response.body).toEqual({
    codi: 'UMa',
    nom: 'Osa Mayor',
    descripcio: 'Text català',
    font: fontCa,
  });
  expect((await request(app).get('/api/v1/constellacions/uma')).status).toBe(404);
  expect(
    (await request(app).get('/api/v1/constellacions/UMa').set('Accept-Language', 'en')).body
      .descripcio,
  ).toBe('English text');
  expect(
    (await request(app).get('/api/v1/constellacions/UMa').set('Accept-Language', 'en')).body.font,
  ).toEqual(fontEn);
});

test('els textos absents es retornen com a null', async () => {
  const service = createCatalegConstellacionsService({
    ...repository,
    find: async () => ({ codi: 'Ori', textos: { ca: { nom: 'Orió' } } }),
  });
  expect(
    (await request(createApp({ catalegConstellacions: service })).get('/api/v1/constellacions/Ori'))
      .body.descripcio,
  ).toBeNull();
  expect(
    (await request(createApp({ catalegConstellacions: service })).get('/api/v1/constellacions/Ori'))
      .body.font,
  ).toBeNull();
});

test('sense base de dades retorna 503 i no intercepta visibles', async () => {
  expect((await request(createApp()).get('/api/v1/constellacions')).status).toBe(503);
  expect((await request(app).get('/api/v1/constellacions/visibles')).status).toBe(400);
});

test('documenta les dues rutes', async () => {
  const response = await request(app).get('/api/v1/openapi.json');
  expect(response.body.paths['/constellacions']).toBeDefined();
  expect(response.body.paths['/constellacions/{codi}']).toBeDefined();
});

test('les constel·lacions visibles es relacionen amb el catàleg pel codi', async () => {
  const rows = JSON.parse(
    readFileSync(resolve(__dirname, '../../../../data/astronomia/constellacions.json'), 'utf8'),
  ) as Array<{ codi: string; textos: unknown }>;
  const repo: ConstellacionsRepository = {
    list: async () => rows,
    find: async (code) => rows.find((item) => item.codi === code),
  };
  const integrated = createApp({
    catalegConstellacions: createCatalegConstellacionsService(repo),
    constellacions: createConstellacionsService({ now: () => new Date('2026-11-30T20:00:00Z') }),
  });
  const visibles = await request(integrated)
    .get('/api/v1/constellacions/visibles')
    .query({ lat: '42.0244', lon: '0.7364', nit: '2026-11-30' });
  const cataleg = await request(integrated)
    .get('/api/v1/constellacions')
    .set('Accept-Language', 'ca');
  expect(visibles.status).toBe(200);
  expect(cataleg.status).toBe(200);
  const noms = new Map<string, string>(
    cataleg.body.map((item: { codi: string; nom: string }) => [item.codi, item.nom]),
  );
  expect(visibles.body.constellacions.length).toBeGreaterThan(0);
  for (const visible of visibles.body.constellacions) expect(noms.get(visible.codi)).toBeTruthy();
  const detall = await request(integrated).get('/api/v1/constellacions/Ori');
  expect(detall.status).toBe(200);
  expect(detall.body.nom).toBe(noms.get('Ori'));
});
