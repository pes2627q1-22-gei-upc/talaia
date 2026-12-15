import { OpenMeteoError, type Coordenades, type OpenMeteoClient } from '@talaia/index';
import type { PrevisioMeteoHora } from '@talaia/shared';

import { createInMemoryIndexRepository } from '../../index/repository';
import {
  DIES_CALENDARI,
  HORES_PASSADES_GUARDADES,
  INTENTS_PER_LOT,
  OBJECTIUS_NOUS,
  PUNTS_PER_LOT,
  iniciHora,
  recalculaIndex,
  type ExecucioWorker,
  type PuntPerRecalcul,
  type RecalculDeps,
} from '../recalcul';

// 21:20 UTC del 16/10: de nit a Catalunya. L'hora en curs comença a les 21:00.
const ARA = new Date('2026-10-16T21:20:00.000Z');
const HORA_MS = 3_600_000;

const meteo = (hora: string, nuvolsTotal = 0): PrevisioMeteoHora => ({
  hora,
  nuvolsTotal,
  nuvolsBaixos: nuvolsTotal,
  nuvolsMitjans: 0,
  nuvolsAlts: 0,
  humitat: 60,
  visibilitat: 30_000,
  temperatura: 8,
  puntRosada: 2,
  precipitacio: 0,
  probabilitatPrecipitacio: 0,
  ventVelocitat: 5,
  ventRafegues: 10,
  ventDireccio: 0,
});

/** Previsió de -2 a +2 hores al voltant de l'hora en curs: 3 hores des de l'hora en curs. */
const previsio = (nuvolsTotal = 0) =>
  [-2, -1, 0, 1, 2].map((d) =>
    meteo(new Date(iniciHora(ARA).getTime() + d * HORA_MS).toISOString(), nuvolsTotal),
  );

const punt = (id: string, sqm: number | null = null): PuntPerRecalcul => ({
  id,
  lat: 41.5,
  lon: 1.5,
  altitud: 500,
  sqm,
});

const PUNTS = [punt('montsec', 21.6), punt('ciutat')];

/** Open-Meteo fals: una previsió per lloc (cel tapat als llocs amb `lat` 41.4), o un error. */
const clientAmb = (respon: (llocs: Coordenades[], crida: number) => PrevisioMeteoHora[][]) => {
  let crida = 0;
  const client: OpenMeteoClient = {
    previsio: jest.fn(async (llocs: Coordenades[]) => respon(llocs, ++crida)),
  };
  return client;
};
const clientBo = () => clientAmb((llocs) => llocs.map(() => previsio(0)));

function setup({
  punts = PUNTS,
  client = clientBo(),
  registraFalla = false,
}: { punts?: PuntPerRecalcul[]; client?: OpenMeteoClient; registraFalla?: boolean } = {}) {
  const indexs = { ...createInMemoryIndexRepository(), esborraAnteriors: jest.fn(async () => {}) };
  const execucions: ExecucioWorker[] = [];
  const espera = jest.fn(async () => {});
  const deps: RecalculDeps = {
    punts: { listPublicats: async () => punts },
    meteo: client,
    indexs,
    execucions: {
      registra: async (e) => {
        if (registraFalla) throw new Error('BD caiguda en registrar');
        execucions.push(e);
      },
    },
    ara: () => ARA,
    espera,
  };
  return { deps, indexs, execucions, client, espera };
}

describe('recalculaIndex', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("desa l'índex de cada punt des de l'hora en curs i registra l'execució", async () => {
    const { deps, indexs, execucions } = setup();

    const resum = await recalculaIndex(deps);

    expect(resum).toMatchObject({ estat: 'ok', punts: 2, hores: 6 });
    const montsec = await indexs.indexsDe('montsec');
    expect(montsec.map((h) => h.hora)).toEqual([
      '2026-10-16T21:00:00.000Z',
      '2026-10-16T22:00:00.000Z',
      '2026-10-16T23:00:00.000Z',
    ]);
    expect(montsec[0]?.foscorEstimada).toBe(false);
    expect((await indexs.indexsDe('ciutat'))[0]?.foscorEstimada).toBe(true);
    expect(execucions).toEqual([
      { iniciadaEl: ARA, acabadaEl: ARA, estat: 'ok', punts: 2, hores: 6 },
    ]);
  });

  it(`esborra l'índex de fa més de ${HORES_PASSADES_GUARDADES} hores`, async () => {
    const { deps, indexs } = setup();
    await recalculaIndex(deps);
    expect(indexs.esborraAnteriors).toHaveBeenCalledWith(new Date('2026-10-15T21:00:00.000Z'));
  });

  it('sense punts publicats no crida Open-Meteo i registra una execució buida', async () => {
    const { deps, client, execucions } = setup({ punts: [] });
    await expect(recalculaIndex(deps)).resolves.toMatchObject({ estat: 'ok', punts: 0, hores: 0 });
    expect(client.previsio).not.toHaveBeenCalled();
    expect(execucions).toHaveLength(1);
  });

  it(`demana Open-Meteo per lots de ${PUNTS_PER_LOT} punts`, async () => {
    const punts = Array.from({ length: 25 }, (_, i) => punt(`p${i}`));
    const { deps, client } = setup({ punts });
    await expect(recalculaIndex(deps)).resolves.toMatchObject({ punts: 25 });
    expect(jest.mocked(client.previsio).mock.calls.map(([llocs]) => llocs.length)).toEqual([
      10, 10, 5,
    ]);
  });

  it("si un lot falla, desa els altres i registra l'error amb els punts del lot", async () => {
    const punts = Array.from({ length: 25 }, (_, i) => punt(`p${i}`));
    const client = clientAmb((llocs, crida) => {
      // Un cos mal format arriba amb status 200: no es torna a provar.
      if (crida === 2) throw new OpenMeteoError('Open-Meteo: cos inesperat', 200);
      return llocs.map(() => previsio());
    });
    const { deps, indexs, execucions } = setup({ punts, client });

    await expect(recalculaIndex(deps)).rejects.toThrow('punts 11–20: Open-Meteo: cos inesperat');

    expect(execucions[0]).toMatchObject({ estat: 'error', punts: 15, hores: 45 });
    expect(await indexs.indexsDe('p0')).toHaveLength(3);
    expect(await indexs.indexsDe('p10')).toHaveLength(0);
    expect(await indexs.indexsDe('p24')).toHaveLength(3);
  });

  it.each([
    ['un timeout', new OpenMeteoError('Open-Meteo: timeout')],
    ['un 503', new OpenMeteoError('Open-Meteo: overloaded', 503)],
    ['un 429', new OpenMeteoError('Open-Meteo: massa peticions', 429)],
  ])('torna a provar un lot després de %s', async (_cas, error) => {
    const client = clientAmb((llocs, crida) => {
      if (crida === 1) throw error;
      return llocs.map(() => previsio());
    });
    const { deps, espera } = setup({ client });
    await expect(recalculaIndex(deps)).resolves.toMatchObject({ estat: 'ok', punts: 2 });
    expect(client.previsio).toHaveBeenCalledTimes(2);
    expect(espera).toHaveBeenCalledTimes(1);
  });

  it(`deixa el lot després de ${INTENTS_PER_LOT} intents`, async () => {
    const client = clientAmb(() => {
      throw new OpenMeteoError('Open-Meteo: overloaded', 503);
    });
    const { deps, execucions } = setup({ client });
    await expect(recalculaIndex(deps)).rejects.toThrow('overloaded');
    expect(client.previsio).toHaveBeenCalledTimes(INTENTS_PER_LOT);
    expect(execucions[0]).toMatchObject({ estat: 'error', punts: 0 });
  });

  it('no torna a provar un error que no és transitori (un 400)', async () => {
    const client = clientAmb(() => {
      throw new OpenMeteoError('Open-Meteo: petició incorrecta', 400);
    });
    const { deps } = setup({ client });
    await expect(recalculaIndex(deps)).rejects.toThrow('petició incorrecta');
    expect(client.previsio).toHaveBeenCalledTimes(1);
  });

  it("si falta la previsió d'un punt, l'error compta els punts ja desats", async () => {
    const client = clientAmb(() => [previsio()]);
    const { deps, execucions } = setup({ client });
    await expect(recalculaIndex(deps)).rejects.toThrow('Falta la previsió del punt ciutat');
    expect(execucions[0]).toMatchObject({ estat: 'error', punts: 1, hores: 3 });
  });

  it("si no es pot registrar l'execució, es manté l'error original", async () => {
    const client = clientAmb(() => {
      throw new OpenMeteoError('Open-Meteo: cos inesperat', 200);
    });
    const { deps } = setup({ client, registraFalla: true });
    await expect(recalculaIndex(deps)).rejects.toThrow('Open-Meteo: cos inesperat');
  });

  it("si no es pot registrar una execució correcta, el resultat continua sent 'ok'", async () => {
    const { deps, indexs } = setup({ registraFalla: true });
    await expect(recalculaIndex(deps)).resolves.toMatchObject({ estat: 'ok', punts: 2 });
    expect(await indexs.indexsDe('montsec')).toHaveLength(3);
  });

  it("amb el senyal d'aturada, no comença cap lot més", async () => {
    const aturada = new AbortController();
    const punts = Array.from({ length: 25 }, (_, i) => punt(`p${i}`));
    const client = clientAmb((llocs) => {
      aturada.abort();
      return llocs.map(() => previsio());
    });
    const { deps, execucions } = setup({ punts, client });

    await expect(recalculaIndex({ ...deps, senyal: aturada.signal })).rejects.toThrow(
      "aturat abans d'acabar (15 punts sense recalcular)",
    );
    expect(client.previsio).toHaveBeenCalledTimes(1);
    expect(execucions[0]).toMatchObject({ estat: 'error', punts: 10 });
  });
});

describe('recalculaIndex · alertes (TG-153)', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it("avalua les alertes amb l'índex ja desat i en registra les notificacions noves", async () => {
    const { deps, indexs, execucions } = setup();
    const alertes = jest.fn(async () => {
      // Quan s'avaluen, l'índex de tots els punts ja és a la taula.
      expect(await indexs.indexsDe('ciutat')).toHaveLength(3);
      return { notificacions: 2 };
    });

    const resum = await recalculaIndex({ ...deps, alertes });

    expect(alertes).toHaveBeenCalledTimes(1);
    expect(alertes).toHaveBeenCalledWith(ARA);
    expect(resum).toMatchObject({ estat: 'ok', punts: 2, notificacions: 2 });
    expect(execucions).toEqual([
      { iniciadaEl: ARA, acabadaEl: ARA, estat: 'ok', punts: 2, hores: 6, notificacions: 2 },
    ]);
  });

  it("si les alertes fallen, el recàlcul acaba bé i l'error queda al log i a l'execució", async () => {
    const { deps, indexs, execucions } = setup();
    const alertes = jest.fn(async () => {
      throw new Error('notificacions_alertes: timeout');
    });

    const resum = await recalculaIndex({ ...deps, alertes });

    expect(resum).toMatchObject({ estat: 'ok', punts: 2, hores: 6 });
    expect(resum).not.toHaveProperty('error');
    expect(await indexs.indexsDe('montsec')).toHaveLength(3);
    expect(execucions[0]).toEqual({
      iniciadaEl: ARA,
      acabadaEl: ARA,
      estat: 'ok',
      punts: 2,
      hores: 6,
      errorAlertes: 'notificacions_alertes: timeout',
    });
    expect(console.error).toHaveBeenCalledWith(
      "[worker] l'avaluació de les alertes ha fallat",
      expect.any(Error),
    );
  });

  it("si l'enviament (TG-154) falla, l'execució registra les notificacions noves i l'error", async () => {
    const { deps, execucions } = setup();
    const alertes = jest.fn(async () => ({
      notificacions: 1,
      errorEnviament: 'Expo Push: timeout',
    }));

    const resum = await recalculaIndex({ ...deps, alertes });

    expect(resum).toMatchObject({
      estat: 'ok',
      notificacions: 1,
      errorAlertes: 'Expo Push: timeout',
    });
    expect(execucions[0]).toMatchObject({ notificacions: 1, errorAlertes: 'Expo Push: timeout' });
  });

  it("també avalua les alertes si ha fallat algun lot, i l'execució continua amb l'error del lot", async () => {
    const punts = Array.from({ length: 25 }, (_, i) => punt(`p${i}`));
    const client = clientAmb((llocs, crida) => {
      if (crida === 2) throw new OpenMeteoError('Open-Meteo: cos inesperat', 200);
      return llocs.map(() => previsio());
    });
    const { deps, execucions } = setup({ punts, client });
    const alertes = jest.fn(async () => ({ notificacions: 1 }));

    await expect(recalculaIndex({ ...deps, alertes })).rejects.toThrow('punts 11–20');

    expect(alertes).toHaveBeenCalledTimes(1);
    expect(execucions[0]).toMatchObject({ estat: 'error', punts: 15, notificacions: 1 });
  });

  it("no avalua les alertes si l'execució no ha desat cap punt", async () => {
    const client = clientAmb(() => {
      throw new OpenMeteoError('Open-Meteo: petició incorrecta', 400);
    });
    const { deps, execucions } = setup({ client });
    const alertes = jest.fn(async () => ({ notificacions: 1 }));

    await expect(recalculaIndex({ ...deps, alertes })).rejects.toThrow('petició incorrecta');
    await recalculaIndex({ ...setup({ punts: [] }).deps, alertes });

    expect(alertes).not.toHaveBeenCalled();
    expect(execucions[0]).not.toHaveProperty('notificacions');
  });

  it("amb el senyal d'aturada, deixa les alertes per a l'execució següent", async () => {
    const aturada = new AbortController();
    const client = clientAmb((llocs) => {
      aturada.abort();
      return llocs.map(() => previsio());
    });
    const { deps } = setup({ client });
    const alertes = jest.fn(async () => ({ notificacions: 1 }));

    await expect(
      recalculaIndex({ ...deps, alertes, senyal: aturada.signal }),
    ).resolves.toMatchObject({ estat: 'ok', punts: 2 });
    expect(alertes).not.toHaveBeenCalled();
  });

  it('sense el port, el recàlcul no en sap res', async () => {
    const { deps, execucions } = setup();
    await recalculaIndex(deps);
    expect(execucions[0]).not.toHaveProperty('notificacions');
    expect(execucions[0]).not.toHaveProperty('errorAlertes');
  });

  describe('índex per fenomen (TG-272, ADR-0041)', () => {
    const PLUJA = {
      inici: '2026-10-10T00:00:00.000Z',
      fi: '2026-10-25T00:00:00.000Z',
      maxim: '2026-10-21T00:00:00.000Z',
      zhr: 20,
      radiant: { ra: 95, dec: 16 },
    };

    it('desa la resta d’objectius de cada punt i hora, a part del cel estrellat', async () => {
      const { deps, indexs } = setup();
      const esdevenimentsActius = jest.fn(async () => ({ pluges: [PLUJA], eclipsis: [] }));

      await recalculaIndex({ ...deps, calendari: { esdevenimentsActius } });

      expect(OBJECTIUS_NOUS).toHaveLength(6);
      expect(OBJECTIUS_NOUS).not.toContain('cel_estrellat');
      for (const objectiu of OBJECTIUS_NOUS) {
        const files = await indexs.indexsObjectiuDe('montsec', objectiu);
        expect(files.map((f) => f.hora)).toEqual([
          '2026-10-16T21:00:00.000Z',
          '2026-10-16T22:00:00.000Z',
          '2026-10-16T23:00:00.000Z',
        ]);
        expect(files.every((f) => f.objectiu === objectiu)).toBe(true);
      }
      // El calendari es llegeix una sola vegada, per als dies de la previsió.
      expect(esdevenimentsActius).toHaveBeenCalledTimes(1);
      expect(esdevenimentsActius).toHaveBeenCalledWith(
        new Date('2026-10-16T21:00:00.000Z'),
        new Date(Date.parse('2026-10-16T21:00:00.000Z') + DIES_CALENDARI * 24 * HORA_MS),
      );
      // Una nit sense eclipsi: l'eclipsi és 0, però hi és (no és «sense calcular»).
      const eclipsi = await indexs.indexsObjectiuDe('montsec', 'eclipsi');
      expect(eclipsi.every((f) => f.valor === 0)).toBe(true);
      // De nit i amb el cel ras, les constel·lacions donen alguna cosa.
      const constellacions = await indexs.indexsObjectiuDe('montsec', 'constellacions');
      expect(constellacions[0]?.valor).toBeGreaterThan(0);
    });

    it('el cel estrellat no canvia: és el de calculaIndexHores', async () => {
      const ambCalendari = setup();
      const senseObjectius = setup();
      await recalculaIndex({
        ...ambCalendari.deps,
        calendari: { esdevenimentsActius: async () => ({ pluges: [], eclipsis: [] }) },
      });
      await recalculaIndex(senseObjectius.deps);
      expect(await ambCalendari.indexs.indexsDe('montsec')).toEqual(
        await senseObjectius.indexs.indexsDe('montsec'),
      );
    });

    it('passa els eclipsis solars del calendari a l’horari i l’obscuració de cada punt', async () => {
      // Un eclipsi solar «global» que no inclou cap eclipsi visible des del punt: no se'n desa cap
      // valor que no sigui 0 (el del 2027 és fora de la previsió d'aquest test).
      const { deps, indexs } = setup();
      const eclipsi = {
        tipus: 'solar' as const,
        inici: '2026-10-16T20:00:00.000Z',
        fi: '2026-10-17T02:00:00.000Z',
      };
      await recalculaIndex({
        ...deps,
        calendari: { esdevenimentsActius: async () => ({ pluges: [], eclipsis: [eclipsi] }) },
      });
      const files = await indexs.indexsObjectiuDe('montsec', 'eclipsi');
      expect(files).toHaveLength(3);
      expect(files.every((f) => f.valor === 0)).toBe(true);
    });

    it('sense calendari no desa ni la pluja d’estels ni l’eclipsi, però sí la resta', async () => {
      const { deps, indexs } = setup();
      await recalculaIndex(deps);
      expect(await indexs.indexsObjectiuDe('montsec', 'pluja_estels')).toEqual([]);
      expect(await indexs.indexsObjectiuDe('montsec', 'eclipsi')).toEqual([]);
      expect(await indexs.indexsObjectiuDe('montsec', 'via_lactia')).toHaveLength(3);
    });

    it('si el calendari falla, registra l’error i desa la resta sense la pluja ni l’eclipsi', async () => {
      const { deps, indexs, execucions } = setup();
      const calendari = {
        esdevenimentsActius: async () => {
          throw new Error('BD caiguda');
        },
      };

      await expect(recalculaIndex({ ...deps, calendari })).rejects.toThrow('calendari: BD caiguda');

      expect(await indexs.indexsDe('montsec')).toHaveLength(3);
      expect(await indexs.indexsObjectiuDe('montsec', 'posta_sol')).toHaveLength(3);
      expect(await indexs.indexsObjectiuDe('montsec', 'pluja_estels')).toEqual([]);
      expect(execucions[0]).toMatchObject({
        estat: 'error',
        punts: 2,
        error: 'calendari: BD caiguda',
      });
    });

    it('marca la humitat corregida només als objectius on la humitat compta', async () => {
      const punts: PuntPerRecalcul[] = [
        {
          ...punt('montsec', 21.6),
          estacio: {
            lat: 41.5,
            lon: 1.5,
            altitud: 500,
            biaixHumitat: 5,
            biaixCalculatEl: new Date('2026-10-16T06:15:00.000Z'),
          },
        },
      ];
      const { deps, indexs } = setup({ punts });
      await recalculaIndex(deps);
      const corregida = async (objectiu: Parameters<typeof indexs.indexsObjectiuDe>[1]) =>
        (await indexs.indexsObjectiuDe('montsec', objectiu)).map(
          (f) => (f as { humitatCorregida?: boolean }).humitatCorregida,
        );
      for (const objectiu of ['via_lactia', 'constellacions'] as const) {
        expect(await corregida(objectiu)).toEqual([true, true, true]);
      }
      // A la posta i la sortida la humitat no hi entra (H = 1): no es cita l'SMC.
      for (const objectiu of ['posta_sol', 'sortida_sol'] as const) {
        expect(await corregida(objectiu)).toEqual([false, false, false]);
      }
    });
  });
});
