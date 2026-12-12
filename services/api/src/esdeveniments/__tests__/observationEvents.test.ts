import type { EsdevenimentsRepository, FilaEsdeveniment } from '../esdevenimentsRepository';
import { createObservationEventsService } from '../esdevenimentsService';

const event: FilaEsdeveniment = {
  codi: 'draconids-2026',
  tipus: 'pluja_estels',
  fenomen: 'draconids',
  inici: new Date('2026-10-06T00:00:00Z'),
  fi: new Date('2026-10-10T23:59:59Z'),
  maxim: null,
  precisio: { inici: 'dia', fi: 'dia', maxim: null },
  textosFenomen: {
    ca: { nom: 'Dracònids', descripcio: 'Pluja' },
    es: { nom: 'Dracónidas', descripcio: 'Lluvia' },
  },
  textosEsdeveniment: {},
  organitzacio: 'IMO',
  metodeCalcul: null,
  radiantMaxim: null,
};

function setup(rows: FilaEsdeveniment[]) {
  const repository: jest.Mocked<EsdevenimentsRepository> = {
    list: jest.fn(async (_inici: Date, _fi: Date) => rows),
    findPublicById: jest.fn(),
    puntReferencia: jest.fn(async () => ({ nom: 'Àger', latitud: 42, longitud: 1 })),
  };
  return { repository, service: createObservationEventsService(repository) };
}

describe('esdeveniments disponibles per a una observació', () => {
  it('filtra amb la mateixa finestra, localitza i manté els intervals llargs', async () => {
    const { repository, service } = setup([
      event,
      {
        ...event,
        codi: 'desembre',
        inici: new Date('2026-12-01T00:00:00Z'),
        fi: new Date('2026-12-20T23:59:59Z'),
      },
    ]);
    const observed = new Date('2026-10-10T21:00:00Z');
    const result = await service.list(observed, 'es');
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({ id: event.codi, nom: 'Dracónidas' });
    expect(repository.list).toHaveBeenCalledWith(
      new Date('2026-10-07T21:00:00Z'),
      new Date('2026-10-13T21:00:00Z'),
    );
  });

  it('retorna buit al límit final exclòs', async () => {
    const { service } = setup([event]);
    expect(await service.list(new Date('2026-10-11T10:00:00Z'))).toEqual({ data: [] });
  });

  it('respon 503 si falta el punt de referència', async () => {
    const { repository, service } = setup([event]);
    repository.puntReferencia.mockResolvedValue(undefined);
    await expect(service.list(new Date('2026-10-10T21:00:00Z'))).rejects.toMatchObject({
      status: 503,
      code: 'reference_point_unavailable',
    });
  });
});
