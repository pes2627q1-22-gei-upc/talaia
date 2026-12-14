import type { IndexHora } from '@talaia/shared';
import { renderHook } from '@testing-library/react-native';

import { useIndexHours } from '../useIndexHours';

// Una hora de la posta: la condició (60 %) arriba com a `sol` (`factorsComuns` de l'API).
const posta: IndexHora = {
  hora: '2026-12-14T16:00:00.000Z',
  valor: 54,
  franja: 'jus',
  factors: { nuvols: 0.9, sol: 0.6, humitat: 1 } as IndexHora['factors'],
  foscorEstimada: false,
};

describe('useIndexHours (TG-341)', () => {
  it('amb hideSun no pinta la fila del Sol, que a la posta és la condició', async () => {
    const keys = async (hideSun: boolean) => {
      const { result } = await renderHook(() => useIndexHours([posta], undefined, 0, { hideSun }));
      return result.current.hours[0]!.factors.map((row) => row.key);
    };
    expect(await keys(false)).toContain('sol');
    expect(await keys(true)).toEqual(['nuvols', 'humitat']);
  });
});
