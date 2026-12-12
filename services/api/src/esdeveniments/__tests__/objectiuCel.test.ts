import { objectiuCel } from '../objectiuCel';

const fila = (tipus: string, fenomen: string, radiantMaxim: unknown = null) => ({
  tipus,
  fenomen,
  radiantMaxim,
});

describe('objectiuCel (TG-247)', () => {
  it.each(['fase_llunar', 'superlluna', 'eclipsi_llunar'])('%s → la Lluna', (tipus) => {
    expect(objectiuCel(fila(tipus, 'lluna-plena'))).toEqual({ tipus: 'lluna' });
  });

  it('la lluna nova → res: no es veu i no hi ha «Apunta al cel»', () => {
    expect(objectiuCel(fila('fase_llunar', 'lluna-nova'))).toBeNull();
  });

  it('una conjunció amb la Lluna → el planeta', () => {
    expect(objectiuCel(fila('conjuncio', 'conjuncio-lluna-jupiter'))).toEqual({
      tipus: 'planeta',
      planeta: 'jupiter',
    });
  });

  it('una conjunció de dos planetes → el primer', () => {
    expect(objectiuCel(fila('conjuncio', 'conjuncio-mart-jupiter'))).toEqual({
      tipus: 'planeta',
      planeta: 'mart',
    });
  });

  it('una conjunció sense cap planeta conegut → res', () => {
    expect(objectiuCel(fila('conjuncio', 'conjuncio-lluna-urano'))).toBeNull();
  });

  it('una pluja d’estels → el radiant (claus en camelCase pel CamelCasePlugin)', () => {
    expect(
      objectiuCel(
        fila('pluja_estels', 'orionids', { ascensioRectaGraus: 95, declinacioGraus: 16 }),
      ),
    ).toEqual({ tipus: 'radiant', ascensioRecta: 95, declinacio: 16 });
  });

  it('una pluja sense radiant o amb un radiant invàlid → res', () => {
    expect(objectiuCel(fila('pluja_estels', 'orionids'))).toBeNull();
    expect(
      objectiuCel(
        fila('pluja_estels', 'orionids', { ascensioRectaGraus: '95', declinacioGraus: 16 }),
      ),
    ).toBeNull();
    expect(
      objectiuCel(
        fila('pluja_estels', 'orionids', { ascensioRectaGraus: 95, declinacioGraus: 120 }),
      ),
    ).toBeNull();
  });

  it('un eclipsi de Sol → res', () => {
    expect(objectiuCel(fila('eclipsi_solar', 'eclipsi-solar-total'))).toBeNull();
  });
});
