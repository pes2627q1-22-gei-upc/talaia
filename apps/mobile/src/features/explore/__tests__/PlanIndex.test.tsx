import { render, screen } from '@testing-library/react-native';

import i18n from '@/core/i18n';
import { plan } from '@/features/plans/__fixtures__/plans';
import { point as detail, hour } from '@/features/point/__fixtures__/point';
import { usePointDetailQuery } from '@/features/point/pointRepository';

import { PlanIndex } from '../PlanIndex';

jest.mock('@/features/point/pointRepository', () => ({ usePointDetailQuery: jest.fn() }));
const query = jest.mocked(usePointDetailQuery);

beforeEach(async () => {
  await i18n.changeLanguage('ca');
});

it('mostra la previsió de l’hora del pla, també en disposició lateral', async () => {
  query.mockReturnValue({
    data: { ...detail, properesHores: [{ ...hour, hora: '2026-10-21T21:00:00Z', valor: 87 }] },
  } as unknown as ReturnType<typeof usePointDetailQuery>);
  await render(<PlanIndex plan={plan()} layout="side" />);
  expect(screen.getByText('87')).toBeOnTheScreen();
  expect(screen.getByText('/100')).toBeOnTheScreen();
  expect(query).toHaveBeenCalledWith('montsec');
});

it('no substitueix la previsió absent per la d’una altra hora', async () => {
  query.mockReturnValue({ data: detail } as unknown as ReturnType<typeof usePointDetailQuery>);
  await render(<PlanIndex plan={plan()} />);
  expect(screen.getByText('No disponible')).toBeOnTheScreen();
});

it('no consulta un punt retirat', async () => {
  query.mockReturnValue({ data: undefined } as unknown as ReturnType<typeof usePointDetailQuery>);
  await render(<PlanIndex plan={plan({ punt: { ...plan().punt, publicat: false } })} />);
  expect(query).toHaveBeenCalledWith('');
});
