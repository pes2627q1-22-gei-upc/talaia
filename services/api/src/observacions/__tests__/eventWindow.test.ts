import {
  observationEventWindow,
  observationMatchesEvent,
  type ObservationEvent,
} from '../eventWindow';

describe('finestra d’un esdeveniment per a una observació', () => {
  const exact: ObservationEvent = {
    inici: new Date('2026-08-10T20:00:00Z'),
    fi: new Date('2026-08-10T21:00:00Z'),
    precisio: { inici: 'hora', fi: 'hora' },
    diesImoUtc: false,
  };

  it('inclou el migdia anterior i exclou el migdia posterior, en hora de Catalunya', () => {
    const window = observationEventWindow(exact);
    expect(window.from.toISOString()).toBe('2026-08-09T10:00:00.000Z');
    expect(window.to.toISOString()).toBe('2026-08-11T10:00:00.000Z');
    expect(observationMatchesEvent(exact, new Date('2026-08-09T09:59:59Z'))).toBe(false);
    expect(observationMatchesEvent(exact, window.from)).toBe(true);
    expect(observationMatchesEvent(exact, new Date('2026-08-11T09:59:59Z'))).toBe(true);
    expect(observationMatchesEvent(exact, window.to)).toBe(false);
  });

  it('interpreta les dates de les pluges IMO com a dies UTC', () => {
    const draconids: ObservationEvent = {
      inici: new Date('2026-10-06T00:00:00Z'),
      fi: new Date('2026-10-10T23:59:59Z'),
      precisio: { inici: 'dia', fi: 'dia' },
      diesImoUtc: true,
    };
    expect(observationEventWindow(draconids)).toEqual({
      from: new Date('2026-10-05T10:00:00Z'),
      to: new Date('2026-10-11T10:00:00Z'),
    });
  });

  it('interpreta les fases calculades pel seu dia local, no pel dia UTC', () => {
    const moon: ObservationEvent = {
      inici: new Date('2026-10-09T22:00:00Z'),
      fi: new Date('2026-10-10T21:59:59Z'),
      precisio: { inici: 'dia', fi: 'dia' },
      diesImoUtc: false,
    };
    expect(observationEventWindow(moon)).toEqual({
      from: new Date('2026-10-09T10:00:00Z'),
      to: new Date('2026-10-11T10:00:00Z'),
    });
  });

  it('no afegeix un dia quan un interval amb hora coneguda acaba a mitjanit local', () => {
    const event = { ...exact, fi: new Date('2026-08-10T22:00:00Z') };
    expect(observationEventWindow(event).to.toISOString()).toBe('2026-08-11T10:00:00.000Z');
  });

  it('respecta el canvi d’hora d’hivern als migdies de la finestra', () => {
    const event: ObservationEvent = {
      inici: new Date('2026-10-24T22:30:00Z'),
      fi: new Date('2026-10-25T01:30:00Z'),
      precisio: { inici: 'hora', fi: 'hora' },
      diesImoUtc: false,
    };
    expect(observationEventWindow(event)).toEqual({
      from: new Date('2026-10-24T10:00:00Z'),
      to: new Date('2026-10-26T11:00:00Z'),
    });
  });

  it('respecta el canvi d’hora d’estiu', () => {
    const event: ObservationEvent = {
      inici: new Date('2026-03-29T00:30:00Z'),
      fi: new Date('2026-03-29T02:30:00Z'),
      precisio: { inici: 'hora', fi: 'hora' },
      diesImoUtc: false,
    };
    expect(observationEventWindow(event)).toEqual({
      from: new Date('2026-03-28T11:00:00Z'),
      to: new Date('2026-03-30T10:00:00Z'),
    });
  });
});
