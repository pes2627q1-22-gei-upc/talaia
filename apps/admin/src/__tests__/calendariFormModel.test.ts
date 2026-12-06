import { describe, expect, it } from 'vitest';
import type { EsdevenimentAdmin } from '@talaia/shared';
import { emptyForm, fromEvent, payload } from '../calendariFormModel';

const event: EsdevenimentAdmin = {
  codi: 'lluna-2027',
  fenomenCodi: 'lluna-nova',
  fontCodi: null,
  metodeCalcul: 'Astronomy Engine',
  referenciaFont: null,
  inici: '2027-10-28T22:00:00.000Z',
  fi: '2027-10-29T21:59:59.000Z',
  maxim: '2027-10-29T13:37:05.000Z',
  precisio: { inici: 'dia', fi: 'dia', maxim: 'segon' },
  rellevancia: 'principal',
  dificultatObservacio: 'baixa',
  zhr: null,
  radiantMaxim: null,
  textos: { ca: { notaVisibilitat: 'Nota', consellObservacio: 'Consell' } },
  publicat: true,
  detallCalcul: { valor: 1 },
  dataActualitzacio: '2026-12-01T00:00:00.000Z',
};
describe('model del formulari de calendari', () => {
  it('conserva els minuts originals de la conjunció quan només es canvien les dates', () => {
    const conjunction = {
      ...event,
      fenomenCodi: 'conjuncio',
      fontCodi: 'nasa',
      metodeCalcul: null,
      inici: '2026-10-05T04:30:00.000Z',
      fi: '2026-10-05T05:30:00.000Z',
      maxim: '2026-10-05T05:00:00.000Z',
      precisio: { inici: 'hora' as const, fi: 'hora' as const, maxim: 'hora' as const },
    };
    const initial = fromEvent(conjunction, 'conjuncio');
    const values = structuredClone(initial);
    values.inici.data = '2026-10-06';
    values.fi.data = '2026-10-06';
    values.maxim!.data = '2026-10-06';
    expect(payload(values, initial, conjunction, 'conjuncio')).toEqual({
      inici: '2026-10-06T04:30:00.000Z',
      fi: '2026-10-06T05:30:00.000Z',
      maxim: '2026-10-06T05:00:00.000Z',
    });
  });
  it('respecta el canvi horari i rebutja una hora civil inexistent en moure la data', () => {
    const timed = {
      ...event,
      inici: '2027-03-26T01:30:00.000Z',
      fi: '2027-03-26T04:30:00.000Z',
      maxim: null,
      precisio: { inici: 'hora' as const, fi: 'hora' as const, maxim: null },
    };
    const initial = fromEvent(timed, 'fase_llunar');
    const changed = structuredClone(initial);
    changed.inici.data = '2027-03-28';
    changed.fi.data = '2027-03-28';
    expect(() => payload(changed, initial, timed, 'fase_llunar')).toThrow('no existeix');
  });
  it('no envia objectes sense canvis quan les claus arriben en un ordre diferent', () => {
    const reordered = {
      ...event,
      precisio: { fi: 'dia' as const, inici: 'dia' as const, maxim: 'segon' as const },
    };
    const initial = fromEvent(reordered, 'fase_llunar');
    expect(
      payload({ ...initial, referenciaFont: 'Referència' }, initial, reordered, 'fase_llunar'),
    ).toEqual({ referenciaFont: 'Referència' });
  });
  it('conserva dates, precisió i traduccions històriques en editar altres dades', () => {
    const initial = fromEvent(event, 'fase_llunar');
    expect(initial.inici.data).toBe('2027-10-29');
    const values = { ...structuredClone(initial), referenciaFont: 'Referència corregida' };
    expect(payload(values, initial, event, 'fase_llunar')).toEqual({
      referenciaFont: 'Referència corregida',
    });
  });
  it('envia els textos sencers quan es modifica una llengua', () => {
    const translated = {
      ...event,
      textos: {
        ...event.textos,
        es: { notaVisibilitat: 'Nota es', consellObservacio: 'Consejo' },
        en: { notaVisibilitat: 'Note', consellObservacio: 'Advice' },
      },
    };
    const initial = fromEvent(translated, 'fase_llunar');
    const values = structuredClone(initial);
    values.textos.ca.notaVisibilitat = 'Nota corregida';
    expect(payload(values, initial, translated, 'fase_llunar')).toEqual({ textos: values.textos });
  });
  it('valida intervals i màxim opcional', () => {
    const initial = fromEvent(event, 'fase_llunar');
    const without = { ...initial, maxim: null };
    expect(payload(without, initial, event, 'fase_llunar')).toEqual({
      maxim: null,
      precisio: { ...event.precisio, maxim: null },
    });
    expect(() =>
      payload(
        { ...initial, fi: { ...initial.fi, data: '2027-10-27' } },
        initial,
        event,
        'fase_llunar',
      ),
    ).toThrow('Revisa les dates');
  });
  it('exigeix les tres llengües en crear', () => {
    const v = emptyForm();
    v.codi = 'prova-2027';
    v.fenomenCodi = 'perseids';
    v.fontCodi = 'imo';
    v.inici.data = '2027-08-01';
    v.fi.data = '2027-08-02';
    expect(() => payload(v, null, null, 'pluja_estels')).toThrow('textos obligatoris');
  });
  it('utilitza límits UTC per a les fonts i dia català per a fases calculades noves', () => {
    const initial = fromEvent(event, 'fase_llunar');
    const changed = {
      ...initial,
      inici: { ...initial.inici, data: '2027-10-30' },
      fi: { ...initial.fi, data: '2027-10-30' },
      maxim: null,
    };
    expect(payload(changed, initial, event, 'fase_llunar')).toMatchObject({
      inici: '2027-10-29T22:00:00.000Z',
      fi: '2027-10-30T21:59:59.000Z',
    });
  });
  it('rebutja una hora inexistent i una hora repetida en editar', () => {
    const initial = fromEvent(event, 'fase_llunar');
    const missing = {
      ...initial,
      inici: { data: '2027-03-28', hora: '02:30', precisio: 'minut' as const },
    };
    expect(() => payload(missing, initial, event, 'fase_llunar')).toThrow('no existeix');
    const repeated = {
      ...initial,
      inici: { data: '2027-10-31', hora: '02:30', precisio: 'minut' as const },
    };
    expect(() => payload(repeated, initial, event, 'fase_llunar')).toThrow('es repeteix');
  });
  it('manté els dies visibles en canviar de mètode a font i preserva l’hora del màxim', () => {
    const initial = fromEvent(event, 'fase_llunar');
    const values = { ...initial, provenance: 'font' as const, fontCodi: 'imo' };
    expect(payload(values, initial, event, 'fase_llunar')).toEqual({
      fontCodi: 'imo',
      metodeCalcul: null,
      inici: '2027-10-29T00:00:00.000Z',
      fi: '2027-10-29T23:59:59.000Z',
    });
  });
  it('manté els dies visibles en canviar de font a mètode i en reobrir', () => {
    const sourced = {
      ...event,
      fontCodi: 'imo',
      metodeCalcul: null,
      inici: '2027-10-29T00:00:00.000Z',
      fi: '2027-10-29T23:59:59.000Z',
    };
    const initial = fromEvent(sourced, 'fase_llunar');
    const changes = payload(
      { ...initial, provenance: 'metode', metodeCalcul: 'Astronomy Engine' },
      initial,
      sourced,
      'fase_llunar',
    );
    expect(changes).toEqual({
      fontCodi: null,
      metodeCalcul: 'Astronomy Engine',
      inici: '2027-10-28T22:00:00.000Z',
      fi: '2027-10-29T21:59:59.000Z',
    });
    const reopened = fromEvent({ ...sourced, ...changes }, 'fase_llunar');
    expect(reopened.inici.data).toBe('2027-10-29');
    expect(reopened.fi.data).toBe('2027-10-29');
    expect(reopened.maxim).toEqual(initial.maxim);
  });
  it('conserva el 10 d’octubre de 2026 en canviar la procedència i reobrir', () => {
    const seed = {
      ...event,
      inici: '2026-10-09T22:00:00.000Z',
      fi: '2026-10-10T21:59:59.000Z',
      maxim: null,
      precisio: { inici: 'dia' as const, fi: 'dia' as const, maxim: null },
    };
    const initial = fromEvent(seed, 'fase_llunar');
    const changes = payload(
      { ...initial, provenance: 'font', fontCodi: 'imo' },
      initial,
      seed,
      'fase_llunar',
    );
    const reopened = fromEvent({ ...seed, ...changes }, 'fase_llunar');
    expect(reopened.inici.data).toBe('2026-10-10');
    expect(reopened.fi.data).toBe('2026-10-10');
  });
  it('aplica la convenció original del fenomen quan també es canvia el tipus', () => {
    const initial = fromEvent(event, 'fase_llunar');
    const changed = {
      ...initial,
      fenomenCodi: 'perseids',
      provenance: 'font' as const,
      fontCodi: 'imo',
    };
    expect(payload(changed, initial, event, 'pluja_estels', 'fase_llunar')).toMatchObject({
      inici: '2027-10-29T00:00:00.000Z',
      fi: '2027-10-29T23:59:59.000Z',
    });
  });
  it('valida la ZHR i les coordenades del radiant abans de guardar', () => {
    const initial = fromEvent(event, 'fase_llunar');
    const make = (changes: Partial<typeof initial>) => ({ ...initial, ...changes });
    expect(() => payload(make({ zhrValor: '-1' }), initial, event, 'pluja_estels')).toThrow(
      'ZHR no pot ser negativa',
    );
    expect(() => payload(make({ zhrValor: 'no-numèric' }), initial, event, 'pluja_estels')).toThrow(
      'valors numèrics',
    );
    expect(() => payload(make({ radiantAR: '48' }), initial, event, 'pluja_estels')).toThrow(
      'dues coordenades',
    );
    expect(() =>
      payload(make({ radiantAR: '360', radiantDec: '0' }), initial, event, 'pluja_estels'),
    ).toThrow('límits');
    expect(() =>
      payload(make({ radiantAR: '48', radiantDec: '-91' }), initial, event, 'pluja_estels'),
    ).toThrow('límits');
    expect(() => payload(make({ zhrValor: '100' }), initial, event, 'fase_llunar')).toThrow(
      'només corresponen',
    );
    expect(
      payload(
        make({ zhrValor: '100', radiantAR: '48', radiantDec: '58' }),
        initial,
        event,
        'pluja_estels',
      ),
    ).toMatchObject({
      zhr: { valor: 100, qualificador: 'estimat' },
      radiantMaxim: { ascensioRectaGraus: 48, declinacioGraus: 58 },
    });
  });
});
