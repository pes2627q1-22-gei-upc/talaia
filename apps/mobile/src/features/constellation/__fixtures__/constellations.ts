import type { ConstellacioFitxa, ConstellacionsVisibles } from '@talaia/shared';

export const orio: ConstellacioFitxa = {
  codi: 'Ori',
  nom: 'Orió',
  descripcio: 'Orió era un caçador gegant. Àrtemis el va col·locar entre les estrelles.',
  font: {
    titol: 'Anexo:Catasterismos',
    autoria: 'Col·laboradors de Viquipèdia',
    url: 'https://es.wikipedia.org/wiki/Anexo:Catasterismos',
    llicencia: 'CC BY-SA 4.0',
    urlLlicencia: 'https://creativecommons.org/licenses/by-sa/4.0/',
    canvis: 'Adaptació i traducció del text original',
  },
};

/** Nit del 15/12/2026: a Catalunya és UTC+1. */
export const visibles: ConstellacionsVisibles = {
  nit: '2026-12-15',
  lat: 41.39,
  lon: 2.17,
  foscor: { inici: '2026-12-15T17:00:00Z', fi: '2026-12-16T06:30:00Z' },
  alcadaMinima: 12,
  constellacions: [
    {
      codi: 'Ori',
      nomLlati: 'Orion',
      alcadaMaxima: 54.4,
      azimut: 180.2,
      horaMaxima: '2026-12-16T00:13:00Z',
      visibleDes: '2026-12-15T19:02:00Z',
      visibleFins: '2026-12-16T05:20:00Z',
      franges: [{ des: '2026-12-15T19:02:00Z', fins: '2026-12-16T05:20:00Z' }],
    },
    {
      codi: 'Lyr',
      nomLlati: 'Lyra',
      alcadaMaxima: 30.6,
      azimut: 292,
      horaMaxima: '2026-12-15T17:33:00Z',
      visibleDes: '2026-12-15T17:00:00Z',
      visibleFins: '2026-12-15T19:23:00Z',
      franges: [
        { des: '2026-12-15T17:00:00Z', fins: '2026-12-15T19:23:00Z' },
        { des: '2026-12-16T05:03:00Z', fins: '2026-12-16T06:30:00Z' },
      ],
    },
  ],
};
