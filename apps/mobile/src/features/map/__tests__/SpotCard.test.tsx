import { fireEvent, render, screen } from '@testing-library/react-native';

import { SpotCard, type SpotCardModel } from '../SpotCard';
import type { SpotState } from '../useMapSpot';

const states: [string, SpotState][] = [
  ['sense índex', { kind: 'idle', action: { label: "Calcula l'índex aquí", onPress: jest.fn() } }],
  ['carregant', { kind: 'loading', label: "S'està calculant l'índex…" }],
  ['amb resultat', { kind: 'result', index: { valor: 81, franja: 'ras' }, at: 'Ara', notes: [] }],
  [
    'amb error',
    { kind: 'problem', title: 'Error', description: 'Torna-ho a provar.', action: null },
  ],
];

const card = (state: SpotState, actions: SpotCardModel['actions']): SpotCardModel => ({
  title: 'Punt triat al mapa',
  notCatalog: 'No és un punt del catàleg',
  coords: 'Lat 42,01 · Lon 1,31',
  travel: null,
  closeLabel: 'Tanca',
  onClose: jest.fn(),
  state,
  actions,
});

describe('SpotCard: accions de segon nivell (TG-215)', () => {
  it.each(states)('%s: pinta cada acció com a enllaç i la prem', async (_case, state) => {
    const propose = jest.fn();
    const save = jest.fn();
    await render(
      <SpotCard
        card={card(state, [
          { label: 'Proposa aquest lloc', onPress: propose },
          { label: 'Desa com a mirador', onPress: save },
        ])}
      />,
    );
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Proposa aquest lloc' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Desa com a mirador' }));
    expect(save).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('link', { name: 'Proposa aquest lloc' }));
    expect(propose).toHaveBeenCalledTimes(1);
  });

  it.each(states)('%s: sense accions no pinta cap enllaç', async (_case, state) => {
    await render(<SpotCard card={card(state, [])} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
