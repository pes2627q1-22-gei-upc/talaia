import { fakeDb } from '../../testing/fakeDb';
import { createEsdevenimentsService } from '../esdevenimentsService';
import type { EsdevenimentsRepository, FilaEsdeveniment } from '../esdevenimentsRepository';
import { createUbicacioRepository, type UbicacioRepository } from '../ubicacioRepository';

const ara = new Date('2026-12-07T10:00:00Z');
const event: FilaEsdeveniment = {
  codi: 'pluja',
  tipus: 'pluja_estels',
  inici: new Date('2026-12-04T00:00:00Z'),
  fi: new Date('2026-12-20T23:59:59Z'),
  maxim: new Date('2026-12-14T14:00:00Z'),
  precisio: { inici: 'dia', fi: 'dia' },
  textosFenomen: { ca: { nom: 'Pluja', descripcio: 'Descripció' } },
  textosEsdeveniment: {},
  organitzacio: 'IMO',
  metodeCalcul: null,
};
const referencia = { nom: 'Àger', latitud: 42, longitud: 1 };
const fila = {
  puntId: 'a',
  nom: 'Montgai',
  latitud: 41,
  longitud: 2,
  objectiu: 'pluja_estels' as const,
  hora: new Date('2026-12-07T21:00:00Z'),
  valor: 80,
  textos: { es: { nom: 'Montgai en castellano' } },
};
const repository: EsdevenimentsRepository = {
  list: async () => [
    event,
    {
      ...event,
      codi: 'futur',
      inici: new Date('2027-01-02T00:00:00Z'),
      fi: new Date('2027-01-04T00:00:00Z'),
    },
  ],
  findPublicById: async () => event,
  puntReferencia: async () => referencia,
};

describe('ubicacions recomanades al llistat', () => {
  it('consulta una sola vegada i retorna la recomanació localitzada i la reserva per a cada esdeveniment', async () => {
    const indexs = jest.fn(async () => [fila]);
    const service = createEsdevenimentsService(repository, { indexs }, () => ara);
    const resposta = await service.list('2026-12-01', '2027-01-31', undefined, 'es');
    expect(indexs).toHaveBeenCalledTimes(1);
    expect(resposta.data[0]?.ubicacio).toEqual({
      nom: 'Montgai en castellano',
      latitud: 41,
      longitud: 2,
    });
    expect(resposta.data[1]?.ubicacio).toEqual(referencia);
  });

  it('usa la reserva si els índexs fallen', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const ubicacions: UbicacioRepository = {
      indexs: async () => {
        throw new Error('inaccessible');
      },
    };
    const service = createEsdevenimentsService(repository, ubicacions, () => ara);
    const resposta = await service.list('2026-12-01', '2026-12-31');
    expect(resposta.data.map((e) => e.ubicacio)).toEqual([referencia, referencia]);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe('repositori d’índexs de les ubicacions', () => {
  it('consulta per lots només els punts publicats, objectius i hores solapades', async () => {
    const { db, queries } = fakeDb();
    await createUbicacioRepository(db).indexs(
      new Date('2026-12-07T20:30:00Z'),
      new Date('2026-12-08T02:00:00Z'),
      ['eclipsi', 'pluja_estels'],
    );
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toContain('inner join "punts_observacio"');
    expect(queries[0]?.sql).toContain('"p"."estat" =');
    expect(queries[0]?.parameters).toEqual([
      'PUBLICAT',
      'eclipsi',
      'pluja_estels',
      new Date('2026-12-07T20:00:00Z'),
      new Date('2026-12-08T02:00:00Z'),
    ]);
  });
});
