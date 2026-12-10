import { ApiError } from '@/core/api/httpClient';

import {
  buildDraftPlan,
  buildNewPlan,
  cleanNotes,
  departsBeforeEnd,
  departureNight,
  draftHours,
  eventFitsDay,
  eventWindow,
  initialDeparture,
  initialDraft,
  isFuture,
  localToIso,
  nightDeparture,
  planErrorKey,
  planEventsRange,
  planRow,
  splitPlaceArticle,
} from '../planModel';
import { plan } from '../__fixtures__/plans';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Un instant local de Catalunya (la zona dels tests, `jest.timezone.js`). */
const local = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(y, m - 1, d, h, min);

it('els tests corren amb la zona de Catalunya (jest.timezone.js)', () => {
  // Sense això, el test d'estiu i hivern dependria de la màquina: la CI és UTC.
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Madrid');
});

describe('localToIso', () => {
  it("a l'hivern, l'hora de Catalunya és UTC+1", () => {
    expect(localToIso('2026-01-15', 23, 15)).toBe('2026-01-15T22:15:00.000Z');
  });

  it("a l'estiu, UTC+2", () => {
    expect(localToIso('2026-07-15', 23, 15)).toBe('2026-07-15T21:15:00.000Z');
  });

  it('una sortida de matinada cau el mateix dia local, i en UTC pot ser el dia abans', () => {
    expect(localToIso('2026-10-22', 0, 30)).toBe('2026-10-21T22:30:00.000Z');
  });

  it('sense minuts, en punt', () => {
    expect(localToIso('2026-10-21', 22)).toBe('2026-10-21T20:00:00.000Z');
  });

  // Les nits del canvi d'hora: l'hora local es converteix amb el desplaçament d'aquell moment.
  it("la nit del 24 al 25/10/2026 (fi de l'horari d'estiu, 03:00 → 02:00)", () => {
    expect(localToIso('2026-10-24', 23)).toBe('2026-10-24T21:00:00.000Z');
    expect(localToIso('2026-10-25', 1, 30)).toBe('2026-10-24T23:30:00.000Z');
    // Les 02:30 hi són dues vegades: es pren la primera (encara a l'estiu).
    expect(localToIso('2026-10-25', 2, 30)).toBe('2026-10-25T00:30:00.000Z');
    expect(localToIso('2026-10-25', 4)).toBe('2026-10-25T03:00:00.000Z');
  });

  it("la nit del 27 al 28/3/2027 (inici de l'horari d'estiu, 02:00 → 03:00)", () => {
    expect(localToIso('2027-03-27', 23)).toBe('2027-03-27T22:00:00.000Z');
    // Les 02:30 no existeixen: passen a les 03:30 d'estiu, com fa el rellotge del mòbil.
    expect(localToIso('2027-03-28', 2, 30)).toBe('2027-03-28T01:30:00.000Z');
    expect(localToIso('2027-03-28', 4)).toBe('2027-03-28T02:00:00.000Z');
  });

  it("una fila d'«Els meus plans» mostra la mateixa hora local que es va triar, també aquestes nits", () => {
    for (const [date, hour] of [
      ['2026-10-25', 1],
      ['2026-10-25', 4],
      ['2027-03-28', 4],
      ['2027-03-27', 23],
    ] as const) {
      const row = planRow(plan({ dataHoraInici: localToIso(date, hour) }), new Map());
      expect([row.day, row.time]).toEqual([date.slice(8), `${String(hour).padStart(2, '0')}:00`]);
    }
  });
});

describe('initialDeparture', () => {
  const now = local(2026, 10, 21, 18, 7);

  it("proposa l'inici de la millor franja de la fitxa", () => {
    expect(initialDeparture('2026-10-21T23:00:00Z', now)).toEqual({
      date: '2026-10-22',
      hour: 1,
      minute: 0,
    });
  });

  it('arrodoneix als 5 minuts de la roda', () => {
    expect(initialDeparture('2026-10-21T21:12:00Z', now)).toEqual({
      date: '2026-10-21',
      hour: 23,
      minute: 15,
    });
  });

  it('sense franja, o amb una franja que ja ha passat o mal formada, avui a les 22:00', () => {
    const tonight = { date: '2026-10-21', hour: 22, minute: 0 };
    expect(initialDeparture(undefined, now)).toEqual(tonight);
    expect(initialDeparture('2026-10-21T10:00:00Z', now)).toEqual(tonight);
    expect(initialDeparture('ahir', now)).toEqual(tonight);
  });

  it('passades les 22:00, la propera hora en punt (també després de mitjanit)', () => {
    expect(initialDeparture(undefined, local(2026, 10, 21, 22, 40))).toEqual({
      date: '2026-10-21',
      hour: 23,
      minute: 0,
    });
    expect(initialDeparture(undefined, local(2026, 10, 21, 23, 40))).toEqual({
      date: '2026-10-22',
      hour: 0,
      minute: 0,
    });
  });
});

it("l'inici ha de ser futur", () => {
  const now = Date.parse('2026-10-21T20:00:00Z');
  expect(isFuture('2026-10-21T20:00:01Z', now)).toBe(true);
  expect(isFuture('2026-10-21T20:00:00Z', now)).toBe(false);
  expect(isFuture('2026-10-21T19:00:00Z', now)).toBe(false);
});

describe('fenòmens del dia', () => {
  const orionides = { inici: '2026-10-02T00:00:00Z', fi: '2026-11-07T00:00:00Z' };
  const llunaPlena = { inici: '2026-10-26T04:12:00Z', fi: '2026-10-26T04:12:00Z' };

  it('la finestra és el dia triat ± 1', () => {
    expect(eventWindow('2026-10-21')).toEqual({ from: '2026-10-20', to: '2026-10-22' });
  });

  it('un fenomen val si el seu interval toca la finestra', () => {
    expect(eventFitsDay(orionides, '2026-10-21')).toBe(true);
    expect(eventFitsDay(llunaPlena, '2026-10-25')).toBe(true);
    expect(eventFitsDay(llunaPlena, '2026-10-27')).toBe(true);
  });

  it('fora de la finestra, no', () => {
    expect(eventFitsDay(llunaPlena, '2026-10-21')).toBe(false);
    expect(eventFitsDay(orionides, '2027-01-10')).toBe(false);
  });
});

it('les notes buides o amb només espais són null', () => {
  expect(cleanNotes('')).toBeNull();
  expect(cleanNotes('   \n ')).toBeNull();
  expect(cleanNotes('  Roba d’abric  ')).toBe('Roba d’abric');
});

const base = {
  puntId: 'montsec',
  esdevenimentId: 'orionides-2026',
  departure: { date: '2026-10-21', hour: 23, minute: 15 },
  notes: ' Frontal vermell ',
};

describe('buildNewPlan', () => {
  it('el cos del POST porta la sortida en UTC i el calendari a null (TG-158)', () => {
    expect(buildNewPlan({ ...base, durationMs: null })).toEqual({
      puntId: 'montsec',
      esdevenimentId: 'orionides-2026',
      dataHoraInici: '2026-10-21T21:15:00.000Z',
      dataHoraFi: null,
      calendariEventId: null,
      notes: 'Frontal vermell',
    });
  });

  it('amb la durada de la franja, envia el final', () => {
    expect(buildNewPlan({ ...base, durationMs: 3 * HOUR }).dataHoraFi).toBe(
      '2026-10-22T00:15:00.000Z',
    );
  });

  it('una durada nul·la o negativa no envia cap final', () => {
    expect(buildNewPlan({ ...base, durationMs: 0 }).dataHoraFi).toBeNull();
    expect(buildNewPlan({ ...base, durationMs: -HOUR }).dataHoraFi).toBeNull();
  });
});

describe('el nou pla de la pantalla 12A (TG-315)', () => {
  it('una hora de la matinada és de l’endemà de la nit, i al revés', () => {
    expect(nightDeparture('2026-10-21', 23, 15)).toEqual({
      date: '2026-10-21',
      hour: 23,
      minute: 15,
    });
    expect(nightDeparture('2026-10-21', 1)).toEqual({ date: '2026-10-22', hour: 1, minute: 0 });
    expect(departureNight({ date: '2026-10-22', hour: 1, minute: 0 })).toBe('2026-10-21');
    expect(departureNight({ date: '2026-10-21', hour: 12, minute: 0 })).toBe('2026-10-21');
  });

  it('les hores comencen a la nit i poden passar de mitjanit', () => {
    const { start, end } = draftHours({ night: '2026-10-21', hours: { from: 23, to: 6 } });
    expect(new Date(start).toISOString()).toBe('2026-10-21T21:00:00.000Z');
    expect(end - start).toBe(7 * HOUR);
    const late = draftHours({ night: '2026-10-21', hours: { from: 1, to: 4 } });
    expect(new Date(late.start).toISOString()).toBe('2026-10-21T23:00:00.000Z');
  });

  it('la nit del canvi d’hora, les hores acaben a l’hora local triada', () => {
    // 24 al 25/10/2026: la nit té 9 hores de 22:00 a 06:00 (03:00 → 02:00).
    const autumn = draftHours({ night: '2026-10-24', hours: { from: 22, to: 6 } });
    expect(new Date(autumn.start).toISOString()).toBe('2026-10-24T20:00:00.000Z');
    expect(new Date(autumn.end).toISOString()).toBe('2026-10-25T05:00:00.000Z');
    // 27 al 28/3/2027: en té 7 (02:00 → 03:00).
    const spring = draftHours({ night: '2027-03-27', hours: { from: 22, to: 6 } });
    expect(new Date(spring.start).toISOString()).toBe('2027-03-27T21:00:00.000Z');
    expect(new Date(spring.end).toISOString()).toBe('2027-03-28T04:00:00.000Z');
  });

  it('s’omple amb la nit i la franja de la fitxa, i surt quan comencen les hores', () => {
    const now = local(2026, 10, 21, 18, 7);
    expect(
      initialDraft(
        { data: '2026-10-21', inici: '2026-10-21T23:00:00Z', fi: '2026-10-22T03:00:00Z' },
        now,
      ),
    ).toEqual({
      night: '2026-10-21',
      hours: { from: 1, to: 5 },
      departure: { date: '2026-10-22', hour: 1, minute: 0 },
    });
  });

  it('sense franja, la de «Què vols veure?» d’aquella nit', () => {
    expect(initialDraft({ data: '2026-10-24' }, local(2026, 10, 21, 18, 7))).toEqual({
      night: '2026-10-24',
      hours: { from: 22, to: 6 },
      departure: { date: '2026-10-24', hour: 22, minute: 0 },
    });
    // Sense nit, aquesta.
    expect(initialDraft({}, local(2026, 10, 21, 18, 7)).night).toBe('2026-10-21');
  });

  it('si la franja ja ha començat, proposa el pròxim pas de 5 minuts i la nit és la seva', () => {
    const draft = initialDraft(
      { data: '2026-10-21', inici: '2026-10-21T19:00:00Z', fi: '2026-10-22T02:00:00Z' },
      local(2026, 10, 21, 22, 40),
    );
    expect(draft.departure).toEqual({ date: '2026-10-21', hour: 22, minute: 45 });
    expect(draft.night).toBe('2026-10-21');
    expect(draft.hours).toEqual({ from: 21, to: 4 });
  });

  it('de matinada, amb la franja començada, el pla es queda a la nit de la fitxa', () => {
    // A la 01:00, una franja de 22:00 a 02:00: no ha de passar a la nit següent.
    const draft = initialDraft(
      { data: '2026-10-21', inici: '2026-10-21T20:00:00Z', fi: '2026-10-22T00:00:00Z' },
      local(2026, 10, 22, 1, 0),
    );
    expect(draft).toEqual({
      night: '2026-10-21',
      hours: { from: 22, to: 2 },
      departure: { date: '2026-10-22', hour: 1, minute: 5 },
    });
    // Si la franja ja s'ha acabat, es proposa la nit següent.
    const ended = initialDraft(
      { data: '2026-10-21', inici: '2026-10-21T20:00:00Z', fi: '2026-10-22T00:00:00Z' },
      local(2026, 10, 22, 3, 0),
    );
    expect(ended.night).toBe('2026-10-22');
  });

  it('unes hores que acaben quan comencen duren una hora', () => {
    const draft = initialDraft(
      { inici: '2026-10-21T21:00:00Z', fi: '2026-10-21T21:00:00Z' },
      local(2026, 10, 21, 18, 7),
    );
    expect(draft.hours).toEqual({ from: 23, to: 0 });
  });

  it('desa de la sortida al final de les hores, sense notes', () => {
    const draft = {
      night: '2026-10-21',
      hours: { from: 1, to: 5 },
      departure: { date: '2026-10-21', hour: 23, minute: 30 },
    };
    expect(buildDraftPlan({ puntId: 'montsec', esdevenimentId: 'orionides-2026', draft })).toEqual({
      puntId: 'montsec',
      esdevenimentId: 'orionides-2026',
      dataHoraInici: '2026-10-21T21:30:00.000Z',
      dataHoraFi: '2026-10-22T03:00:00.000Z',
      calendariEventId: null,
      notes: null,
    });
    expect(departsBeforeEnd(draft)).toBe(true);
    expect(
      departsBeforeEnd({ ...draft, departure: { date: '2026-10-22', hour: 5, minute: 0 } }),
    ).toBe(false);
  });
});

describe('planErrorKey', () => {
  it.each([
    [new ApiError(409, 'plan_already_exists', ''), 'alreadyExists'],
    [new ApiError(409, 'plan_limit_reached', ''), 'limitReached'],
    [new ApiError(422, 'punt_not_found', ''), 'pointGone'],
    [new ApiError(422, 'event_not_found', ''), 'generic'],
    [new ApiError(400, 'validation_error', ''), 'generic'],
    [new ApiError(404, 'profile_not_found', ''), 'generic'],
    [new TypeError('Network request failed'), 'generic'],
  ])('%s → %s', (error, key) => {
    expect(planErrorKey(error)).toBe(key);
  });

  it('el compte bloquejat ja el mostra AccountBlockedScreen', () => {
    expect(planErrorKey(new ApiError(403, 'account_blocked', ''))).toBeNull();
  });
});

describe('«Els meus plans» (TG-160)', () => {
  const names = new Map([['orionides-2026', 'Oriònides']]);

  it('una fila sense fenomen: data i hora de sortida locals, municipi i punt', () => {
    expect(planRow(plan(), names)).toEqual({
      id: 'p1',
      puntId: 'montsec',
      day: '21',
      month: 9,
      time: '23:15',
      hour: 23,
      phenomenon: null,
      eventLinked: false,
      eventRetired: false,
      place: { article: null, name: 'Àger' },
      pointName: 'Serra del Montsec',
      retired: false,
      participant: false,
    });
  });

  it('un pla on s’ha unit amb el codi és de participant (TG-303)', () => {
    expect(planRow({ ...plan(), rol: 'participant' }, names).participant).toBe(true);
    expect(planRow({ ...plan(), rol: 'creador' }, names).participant).toBe(false);
  });

  it('amb fenomen, el nom surt del seu codi; un codi desconegut queda sense nom', () => {
    expect(planRow(plan({ esdevenimentId: 'orionides-2026' }), names).phenomenon).toBe('Oriònides');
    expect(planRow(plan({ esdevenimentId: 'altre' }), names).phenomenon).toBeNull();
  });

  it("un pla que creua la mitjanit surt el dia i a l'hora de la sortida, amb o sense final", () => {
    const crossing = {
      // 2 de novembre a les 23:30 (CET, UTC+1) fins a la 01:30 de l'endemà.
      dataHoraInici: '2026-11-02T22:30:00.000Z',
      dataHoraFi: '2026-11-03T00:30:00.000Z',
    };
    expect(planRow(plan(crossing), names)).toMatchObject({ day: '02', month: 10, time: '23:30' });
    expect(planRow(plan({ ...crossing, dataHoraFi: null }), names)).toMatchObject({
      day: '02',
      time: '23:30',
    });
    // Sortida a la una: la vista diu «a la 01:00».
    expect(planRow(plan({ dataHoraInici: '2026-11-03T00:00:00.000Z' }), names)).toMatchObject({
      day: '03',
      time: '01:00',
      hour: 1,
    });
  });

  it('un punt retirat es marca: la fila no es pot obrir', () => {
    const retired = plan({ punt: { ...plan().punt, publicat: false } });
    expect(planRow(retired, names).retired).toBe(true);
  });

  it("separa l'article que el català contrau («al Pont de Suert», «als Hostalets»)", () => {
    expect(splitPlaceArticle('El Pont de Suert')).toEqual({ article: 'el', name: 'Pont de Suert' });
    expect(splitPlaceArticle('Els Hostalets de Pierola')).toEqual({
      article: 'els',
      name: 'Hostalets de Pierola',
    });
    expect(splitPlaceArticle('Prades')).toEqual({ article: null, name: 'Prades' });
    expect(splitPlaceArticle("L'Escala")).toEqual({ article: null, name: "L'Escala" });
    expect(splitPlaceArticle('Elna')).toEqual({ article: null, name: 'Elna' });
    expect(splitPlaceArticle('el  Brull')).toEqual({ article: 'el', name: 'Brull' });
    expect(splitPlaceArticle('la Ràpita')).toEqual({ article: null, name: 'la Ràpita' });
  });

  describe('planEventsRange', () => {
    it('sense cap pla amb fenomen, no cal demanar res', () => {
      expect(planEventsRange([plan()])).toBeNull();
      expect(planEventsRange([])).toBeNull();
    });

    it('els dies (de Catalunya) dels plans amb fenomen, amb el dia ± 1 de «Crea un pla»', () => {
      const plans = [
        plan({ id: 'a', esdevenimentId: 'x', dataHoraInici: '2026-10-21T21:15:00Z' }),
        plan({ id: 'b', dataHoraInici: '2026-10-01T20:00:00Z' }),
        // A les 23:30 locals del 2 de novembre: a Catalunya encara és dia 2.
        plan({ id: 'c', esdevenimentId: 'y', dataHoraInici: '2026-11-02T22:30:00Z' }),
      ];
      expect(planEventsRange(plans)).toEqual({ from: '2026-10-20', to: '2026-11-03' });
    });

    it('els passats arriben en ordre descendent: el rang continua anant de from a to', () => {
      const plans = [
        plan({ id: 'c', esdevenimentId: 'z', dataHoraInici: '2026-11-02T22:30:00Z' }),
        plan({ id: 'b', esdevenimentId: 'y', dataHoraInici: '2026-10-21T21:15:00Z' }),
        plan({ id: 'a', esdevenimentId: 'x', dataHoraInici: '2026-08-12T20:00:00Z' }),
      ];
      const range = planEventsRange(plans)!;
      expect(range).toEqual({ from: '2026-08-11', to: '2026-11-03' });
      expect(range.from <= range.to).toBe(true);
    });

    it("una sortida a les 23:15 troba l'eclipsi de les 02:00 de l'endemà, com a «Crea un pla»", () => {
      // 21/10 a les 23:15 (CEST) i un eclipsi el 22/10 a les 02:00 (00:00 UTC).
      const eclipse = { inici: '2026-10-22T00:00:00Z', fi: '2026-10-22T01:00:00Z' };
      const departure = plan({ esdevenimentId: 'eclipsi', dataHoraInici: '2026-10-21T21:15:00Z' });
      expect(eventFitsDay(eclipse, '2026-10-21')).toBe(true);
      const range = planEventsRange([departure])!;
      expect(range.from <= '2026-10-22' && '2026-10-22' <= range.to).toBe(true);
    });

    it("no passa dels 366 dies de /esdeveniments: es queda amb l'any del primer pla", () => {
      const plans = [
        plan({ id: 'a', esdevenimentId: 'x', dataHoraInici: '2026-11-20T21:00:00Z' }),
        plan({ id: 'b', esdevenimentId: 'y', dataHoraInici: '2027-08-12T21:00:00Z' }),
        plan({ id: 'c', esdevenimentId: 'z', dataHoraInici: '2028-01-03T21:00:00Z' }),
      ];
      expect(planEventsRange(plans)).toEqual({ from: '2026-11-19', to: '2027-08-13' });
    });

    it('amb el dia de més a cada banda, la consulta més llarga és de 366 dies', () => {
      const days = (range: { from: string; to: string }) =>
        (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000 + 1;
      const first = plan({ id: 'a', esdevenimentId: 'x', dataHoraInici: '2027-01-10T20:00:00Z' });
      // 363 dies després del primer, hi entra; 364, ja no.
      const last = plan({ id: 'b', esdevenimentId: 'y', dataHoraInici: '2028-01-08T20:00:00Z' });
      const beyond = plan({ id: 'c', esdevenimentId: 'z', dataHoraInici: '2028-01-09T20:00:00Z' });
      const range = planEventsRange([first, last, beyond])!;
      expect(range).toEqual({ from: '2027-01-09', to: '2028-01-09' });
      expect(days(range)).toBe(366);
    });
  });
});
