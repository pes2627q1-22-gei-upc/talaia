import { describe, expect, it } from 'vitest';
import { diaAUTC, formulariAInstant, horaCatalanaAUTC, instantAFormulari } from '../calendariDates';

describe('dates del calendari administratiu', () => {
  it('converteix les hores catalanes segons hivern i estiu', () => {
    expect(horaCatalanaAUTC('2027-01-15', '21:35')).toBe('2027-01-15T20:35:00.000Z');
    expect(horaCatalanaAUTC('2027-08-15', '21:35:13')).toBe('2027-08-15T19:35:13.000Z');
  });
  it('rebutja hores inexistents o repetides en canvis d’hora', () => {
    expect(() => horaCatalanaAUTC('2027-03-28', '02:30')).toThrow('no existeix');
    expect(() => horaCatalanaAUTC('2027-10-31', '02:30')).toThrow('es repeteix');
    expect(horaCatalanaAUTC('2027-03-28', '03:30')).toBe('2027-03-28T01:30:00.000Z');
  });
  it('respecta els límits de dia UTC importats i els dies civils de Catalunya', () => {
    expect(diaAUTC('2027-10-29', 'inici', 'utc')).toBe('2027-10-29T00:00:00.000Z');
    expect(diaAUTC('2027-10-29', 'fi', 'utc')).toBe('2027-10-29T23:59:59.000Z');
    expect(diaAUTC('2027-10-29', 'maxim', 'utc')).toBe('2027-10-29T12:00:00.000Z');
    expect(diaAUTC('2027-10-29', 'inici', 'catala')).toBe('2027-10-28T22:00:00.000Z');
    expect(diaAUTC('2027-10-29', 'fi', 'catala')).toBe('2027-10-29T21:59:59.000Z');
    expect(diaAUTC('2027-10-31', 'fi', 'catala')).toBe('2027-10-31T22:59:59.000Z');
  });
  it('mostra el dia i la precisió sense inventar hores', () => {
    expect(instantAFormulari('2027-10-29T23:59:59Z', 'dia', 'utc')).toEqual({
      data: '2027-10-29',
      hora: '',
      precisio: 'dia',
    });
    expect(instantAFormulari('2027-10-28T22:00:00Z', 'dia', 'catala')).toEqual({
      data: '2027-10-29',
      hora: '',
      precisio: 'dia',
    });
    expect(instantAFormulari('2027-08-15T19:35:13Z', 'minut', 'utc')).toEqual({
      data: '2027-08-15',
      hora: '21:35',
      precisio: 'minut',
    });
  });
  it('rebutja dates i hores invàlides', () => {
    expect(() => diaAUTC('2027-02-30', 'inici', 'utc')).toThrow('Data invàlida');
    expect(() => horaCatalanaAUTC('2027-01-15', '25:00')).toThrow('Hora invàlida');
  });
  it('converteix cada precisió sense inventar minuts o segons coneguts', () => {
    expect(
      formulariAInstant({ data: '2027-08-15', hora: '21', precisio: 'hora' }, 'maxim', 'utc'),
    ).toBe('2027-08-15T19:00:00.000Z');
    expect(
      formulariAInstant({ data: '2027-08-15', hora: '21:35', precisio: 'minut' }, 'maxim', 'utc'),
    ).toBe('2027-08-15T19:35:00.000Z');
    expect(
      formulariAInstant(
        { data: '2027-08-15', hora: '21:35:13', precisio: 'segon' },
        'maxim',
        'utc',
      ),
    ).toBe('2027-08-15T19:35:13.000Z');
    expect(() =>
      formulariAInstant({ data: '2027-08-15', hora: '21:35', precisio: 'hora' }, 'maxim', 'utc'),
    ).toThrow('precisió');
  });
});
