import { fireEvent, render, screen } from '@testing-library/react-native';
import { useRouter } from 'expo-router';

import i18n from '@/core/i18n';
import { usePlansQuery } from '@/features/plans/plansRepository';
import { plan } from '@/features/plans/__fixtures__/plans';

import { PlansSection } from '../PlansSection';

jest.mock('expo-router', () => ({ useRouter: jest.fn() }));
jest.mock('@/features/plans/plansRepository', () => ({ usePlansQuery: jest.fn() }));
jest.mock('../PlanIndex', () => ({ PlanIndex: () => null }));

const push = jest.fn();
const query = jest.mocked(usePlansQuery);

beforeEach(async () => {
  push.mockReset();
  jest.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);
  await i18n.changeLanguage('ca');
});

it('no mostra la secció sense plans', async () => {
  query.mockReturnValue({ data: [] } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<PlansSection />);
  expect(screen.queryByText('Els teus plans')).toBeNull();
});

it('mostra fins a dos plans i obre el pla amb origen Explora', async () => {
  query.mockReturnValue({
    data: [plan(), plan({ id: 'segon' }), plan({ id: 'tercer' })],
  } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<PlansSection />);
  expect(screen.getByText('Els teus plans')).toBeOnTheScreen();
  const buttons = screen.getAllByRole('button');
  expect(buttons).toHaveLength(2);
  await fireEvent.press(buttons[0]!);
  expect(push).toHaveBeenCalledWith({
    pathname: '/pla/[id]',
    params: { id: 'p1', des: 'explora' },
  });
});

it('fa servir el títol compartit per a un fenomen retirat i un municipi sense article', async () => {
  query.mockReturnValue({
    data: [
      plan({
        esdevenimentId: 'event',
        esdeveniment: { nom: 'Oriònides', publicat: false },
        punt: { id: 'montsec', nom: 'Mirador', municipi: 'Collada de Toses', publicat: true },
        dataHoraInici: '2026-12-09T21:00:00Z',
      }),
    ],
  } as unknown as ReturnType<typeof usePlansQuery>);
  await render(<PlansSection />);
  expect(screen.getByText('Oriònides (retirat) a Collada de Toses')).toBeOnTheScreen();
});
