import i18n from '@/core/i18n';

import { describeAlert, summarizeAlert } from '../alertSentence';

const alert = {
  objectiu: 'pluja_estels' as const,
  indexMinim: 70,
  distanciaMaxKm: 60,
  avisaEnArribar: true,
  horaAvis: null,
};
const barcelona = { kind: 'zone' as const, name: 'Barcelona' };
const current = { kind: 'current' as const };

describe('describeAlert (TG-318)', () => {
  afterAll(() => i18n.changeLanguage('ca'));

  describe('en català', () => {
    beforeAll(() => i18n.changeLanguage('ca'));
    const t = i18n.t.bind(i18n);

    it('una zona: amb el nom del lloc', () => {
      expect(describeAlert(alert, barcelona, t)).toBe(
        "Avisa'm si l'índex de pluja d'estels és de 70 o més a menys d'1 h 15 min en cotxe de Barcelona.",
      );
    });

    it('la meva ubicació', () => {
      expect(describeAlert({ ...alert, objectiu: 'cel_estrellat' }, current, t)).toBe(
        "Avisa'm si l'índex de cel estrellat és de 70 o més a menys d'1 h 15 min en cotxe de la meva ubicació.",
      );
    });

    it('una zona sense nom, i davant de vocal, amb apòstrof', () => {
      expect(describeAlert(alert, { kind: 'zone', name: '' }, t)).toMatch(
        /cotxe de la zona triada\.$/,
      );
      expect(describeAlert(alert, { kind: 'zone', name: 'Olot' }, t)).toMatch(/cotxe d'Olot\.$/);
      expect(describeAlert({ ...alert, objectiu: 'eclipsi' }, barcelona, t)).toMatch(
        /l'índex d'eclipsi és/,
      );
    });

    it('a una hora concreta: l’hora al davant', () => {
      expect(describeAlert({ ...alert, avisaEnArribar: false, horaAvis: 21 }, barcelona, t)).toBe(
        "Cada nit a les 21:00, avisa'm si l'índex de pluja d'estels és de 70 o més a menys d'1 h 15 min en cotxe de Barcelona.",
      );
    });
  });

  it('en castellà', async () => {
    await i18n.changeLanguage('es');
    const t = i18n.t.bind(i18n);
    expect(describeAlert(alert, barcelona, t)).toBe(
      'Avísame si el índice de lluvia de estrellas es de 70 o más a menos de 1 h 15 min en coche de Barcelona.',
    );
    expect(describeAlert(alert, current, t)).toMatch(/de mi ubicación\.$/);
  });

  it('en anglès', async () => {
    await i18n.changeLanguage('en');
    const t = i18n.t.bind(i18n);
    expect(describeAlert(alert, barcelona, t)).toBe(
      'Notify me if the meteor shower index is 70 or more within a 1 h 15 min drive of Barcelona.',
    );
    expect(describeAlert({ ...alert, avisaEnArribar: false, horaAvis: 21 }, current, t)).toBe(
      'Every night at 21:00, notify me if the meteor shower index is 70 or more within a 1 h 15 min drive of my location.',
    );
  });
});

describe('summarizeAlert (TG-318)', () => {
  afterAll(() => i18n.changeLanguage('ca'));

  it('el resum curt de la llista, en les tres llengües', async () => {
    await i18n.changeLanguage('ca');
    expect(summarizeAlert(alert, barcelona, i18n.t.bind(i18n))).toBe(
      "Índex de 70 o més a menys d'1 h 15 min en cotxe de Barcelona",
    );
    expect(summarizeAlert(alert, { kind: 'zone', name: 'Olot' }, i18n.t.bind(i18n))).toBe(
      "Índex de 70 o més a menys d'1 h 15 min en cotxe d'Olot",
    );
    await i18n.changeLanguage('es');
    expect(summarizeAlert(alert, barcelona, i18n.t.bind(i18n))).toBe(
      'Índice de 70 o más a menos de 1 h 15 min en coche de Barcelona',
    );
    await i18n.changeLanguage('en');
    expect(summarizeAlert(alert, barcelona, i18n.t.bind(i18n))).toBe(
      'Index 70 or more within a 1 h 15 min drive of Barcelona',
    );
  });
});
