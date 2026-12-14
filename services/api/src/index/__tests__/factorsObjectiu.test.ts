import { factorsComuns } from '../factorsObjectiu';

describe('factorsComuns (TG-341)', () => {
  it('la posta no porta Sol: la condició en fa el paper i la foscor i la Lluna no hi surten', () => {
    const f = factorsComuns({ nuvols: 0.8, condicio: 0, qualitat: 1, humitat: 1, horitzo: 1 });
    expect(f).toEqual({ nuvols: 0.8, sol: 0, foscor: undefined, lluna: undefined, humitat: 1 });
    expect(JSON.parse(JSON.stringify(f))).toEqual({ nuvols: 0.8, sol: 0, humitat: 1 });
  });

  it('la Via Làctia conserva el seu Sol, la foscor i la Lluna', () => {
    expect(
      factorsComuns({
        nuvols: 1,
        condicio: 0.5,
        qualitat: 0.9,
        humitat: 1,
        sol: 0.5,
        foscor: 0.9,
        lluna: 1,
      }),
    ).toEqual({ nuvols: 1, sol: 0.5, foscor: 0.9, lluna: 1, humitat: 1 });
  });
});
