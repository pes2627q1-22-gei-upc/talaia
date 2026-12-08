import type { Alerta, AlertaNova, Recomanacio } from '@talaia/shared';

import {
  alertChanges,
  bandOf,
  kmToTravel,
  notifyTypeOf,
  reachingPoints,
  reachQuery,
  travelToKm,
} from '../newAlertModel';

describe('newAlertModel', () => {
  const alertOrigin = { lat: 42.1, lon: 1.8 };

  it('reachQuery: les condicions de l’alerta, amb els km desats tornats a minuts', () => {
    const alert = {
      objectiu: 'via_lactia',
      origen: alertOrigin,
      distanciaMaxKm: 115,
    } as const;
    expect(reachQuery(alert)).toEqual({
      objectiu: 'via_lactia',
      origen: { lat: 42.1, lon: 1.8 },
      // 115 × 1,3 = 149,5 → 150, i un minut més.
      tempsMaxim: 151,
      limit: 100,
    });
  });

  it('reachQuery: el radi que en treu l’API (minuts / 1,3, a 100 m) sempre cobreix el de l’alerta', () => {
    // La mateixa conversió que `rutesEnLiniaRecta` de l'API.
    const apiRadius = (minutes: number) => Math.round((minutes / 1.3) * 10) / 10;
    for (let km = 1; km <= 200; km += 1) {
      const { tempsMaxim } = reachQuery({
        objectiu: 'cel_estrellat',
        origen: alertOrigin,
        distanciaMaxKm: km,
      });
      expect(apiRadius(tempsMaxim ?? 0)).toBeGreaterThanOrEqual(km);
    }
  });

  describe('reachingPoints (HU48)', () => {
    const punt = (nom: string, valor: number | null, distanciaKm = 10) =>
      ({
        nom,
        distanciaKm,
        millorHora: valor === null ? null : { valor },
      }) as unknown as Recomanacio;
    const alert = { distanciaMaxKm: 115, indexMinim: 75 };

    it('compta els punts dins del radi amb la millor hora ≥ el mínim; el millor és el primer', () => {
      const punts = [
        punt('Montsec', 90),
        punt('Cadí', 75),
        punt('Garraf', 74),
        punt('Prades', null),
      ];
      const result = reachingPoints(punts, alert);
      expect(result).toMatchObject({ count: 2, inRadius: true, withForecast: true });
      expect(result.best?.nom).toBe('Montsec');
    });

    it('el radi és el de l’alerta, com al worker: el límit hi entra i el que el passa, no', () => {
      const result = reachingPoints([punt('Vallter', 100, 115.1), punt('Cadí', 80, 115)], alert);
      expect(result).toMatchObject({ count: 1, inRadius: true });
      expect(result.best?.nom).toBe('Cadí');
      expect(reachingPoints([punt('Vallter', 100, 115.1)], alert)).toEqual({
        count: 0,
        best: null,
        inRadius: false,
        withForecast: false,
      });
    });

    it('amb un mínim de 0, un índex 0 no compta: el worker no avisa mai amb un 0', () => {
      const result = reachingPoints([punt('Montsec', 0), punt('Cadí', 1)], {
        ...alert,
        indexMinim: 0,
      });
      expect(result).toMatchObject({ count: 1, withForecast: true });
      expect(result.best?.nom).toBe('Cadí');
    });

    it('distingeix cap punt al mínim, cap punt amb previsió i cap punt dins del radi', () => {
      expect(reachingPoints([punt('Garraf', 40)], alert)).toEqual({
        count: 0,
        best: null,
        inRadius: true,
        withForecast: true,
      });
      expect(reachingPoints([punt('Prades', null)], alert)).toEqual({
        count: 0,
        best: null,
        inRadius: true,
        withForecast: false,
      });
      expect(reachingPoints([], alert)).toMatchObject({ count: 0, inRadius: false });
    });
  });

  it('les franges de l’índex: 0–39 tapat, 40–69 justet, 70–100 cel ras', () => {
    expect([0, 39, 40, 69, 70, 100].map(bandOf)).toEqual([
      'tap',
      'tap',
      'jus',
      'jus',
      'ras',
      'ras',
    ]);
  });

  it('el temps de cotxe es desa en km com a /recomanacions i es torna a llegir igual', () => {
    expect(travelToKm(150)).toBe(115);
    expect(travelToKm(240)).toBe(185);
    for (const minutes of [30, 45, 90, 150, 240]) {
      expect(kmToTravel(travelToKm(minutes))).toBe(minutes);
    }
  });

  it('una distància fora de la barra es mostra al límit més proper', () => {
    expect(kmToTravel(1)).toBe(30);
    expect(kmToTravel(200)).toBe(240);
  });

  describe('alertChanges (HU18)', () => {
    const saved: Alerta = {
      id: 'a1',
      objectiu: 'pluja_estels',
      origen: { lat: 41.387, lon: 2.169 },
      // Desada amb una altra estimació: 37 km no cau just en un pas de la barra.
      distanciaMaxKm: 37,
      indexMinim: 70,
      avisaEnArribar: false,
      horaAvis: 18,
      activa: true,
      dataCreacio: '2026-11-12T19:00:00Z',
      dataActualitzacio: '2026-11-12T19:00:00Z',
    };
    const travel = kmToTravel(saved.distanciaMaxKm);
    const form: AlertaNova = {
      objectiu: saved.objectiu,
      origen: saved.origen,
      distanciaMaxKm: travelToKm(travel),
      indexMinim: saved.indexMinim,
      avisaEnArribar: saved.avisaEnArribar,
      horaAvis: saved.horaAvis,
    };

    it('sense tocar res no hi ha canvis, encara que la distància s’arrodoneixi a la barra', () => {
      expect(form.distanciaMaxKm).not.toBe(saved.distanciaMaxKm);
      expect(alertChanges(saved, form, travel)).toEqual({});
    });

    it('només hi van els camps que canvien', () => {
      const changed = {
        ...form,
        objectiu: 'via_lactia' as const,
        origen: { lat: 42.1, lon: 1.84 },
        indexMinim: 85,
        avisaEnArribar: true,
        horaAvis: null,
      };
      expect(alertChanges(saved, changed, travel)).toEqual({
        objectiu: 'via_lactia',
        origen: { lat: 42.1, lon: 1.84 },
        indexMinim: 85,
        avisaEnArribar: true,
        horaAvis: null,
      });
      expect(alertChanges(saved, { ...form, distanciaMaxKm: 185 }, 240)).toEqual({
        distanciaMaxKm: 185,
      });
    });

    it('si el tipus d’avís és el mateix, només hi va l’hora quan canvia', () => {
      expect(alertChanges(saved, { ...form, horaAvis: 21 }, travel)).toEqual({ horaAvis: 21 });
      // Passar a «a una hora» deixa l'alerta només amb un tipus.
      const reach = { ...saved, avisaEnArribar: true, horaAvis: null };
      expect(alertChanges(reach, form, travel)).toEqual({ avisaEnArribar: false, horaAvis: 18 });
    });

    it('una alerta d’abans amb tots dos avisos és «en arribar» i no canvia si no es toca', () => {
      const both = { ...saved, avisaEnArribar: true, horaAvis: 21 };
      expect(notifyTypeOf(both)).toBe('reach');
      expect(alertChanges(both, { ...form, avisaEnArribar: true, horaAvis: null }, travel)).toEqual(
        {},
      );
    });
  });
});
