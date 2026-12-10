import { directionFromAzimuth } from '../constellationModel';

it('arrodoneix l’azimut al punt cardinal més proper', () => {
  expect(directionFromAzimuth(0)).toBe('N');
  expect(directionFromAzimuth(22)).toBe('N');
  expect(directionFromAzimuth(23)).toBe('NE');
  expect(directionFromAzimuth(146.4)).toBe('SE');
  expect(directionFromAzimuth(180)).toBe('S');
  expect(directionFromAzimuth(292)).toBe('W');
  expect(directionFromAzimuth(338)).toBe('N');
  expect(directionFromAzimuth(360)).toBe('N');
  expect(directionFromAzimuth(-45)).toBe('NW');
});
