import { fireEvent, render, screen } from '@testing-library/react-native';

import type { IndexHour } from '@/features/point/useIndexHours';

import { SpotCard, type SpotCardModel } from '../SpotCard';
import type { SpotState } from '../useMapSpot';

const hour = (id: string, label: string, value: number, dayLabel?: string): IndexHour => ({
  id,
  label,
  time: `${label}:00`,
  date: `${label}:00`,
  value,
  level: value < 40 ? 'tap' : value < 70 ? 'jus' : 'ras',
  factors: [
    {
      key: 'nuvols',
      icon: 'cloud',
      label: 'Núvols',
      hint: 'Cel net',
      note: undefined,
      value,
      level: 'ras',
    },
  ],
  factorsTitle: `Per què a les ${label}:00 l'índex és ${value}`,
  accessibilityLabel: `${label}:00: índex ${value} de 100`,
  tag: undefined,
  isBest: false,
  dayLabel,
});

const forecast: SpotState = {
  kind: 'result',
  index: { valor: 81, franja: 'ras' },
  at: 'Ara',
  best: { label: 'Millor: nit de dc. 9, de 21:00 a 23:00 · 90/100', level: 'ras' },
  notes: [],
  breakdown: {
    hours: [
      hour('2026-12-08T20:00:00Z', '21', 45, 'dt. 8'),
      hour('2026-12-09T20:00:00Z', '21', 90, 'dc. 9'),
    ],
    defaultHourId: '2026-12-09T20:00:00Z',
    hoursLabel: 'Previsió hora a hora',
    timezoneLabel: 'Hora local de Catalunya',
    noHours: 'Encara no hi ha previsió de nit per a aquest lloc.',
    indexExplanation: "L'índex va de 0 a 100.",
    hoursTapHint: "Toca una hora per veure'n el desglossament.",
    hourA11yHint: 'Mostra els factors',
    hoursLoading: false,
    hoursError: undefined,
    retryLabel: 'Torna-ho a provar',
    retry: jest.fn(),
  },
};

const states: [string, SpotState][] = [
  ['sense índex', { kind: 'idle', action: { label: "Calcula l'índex aquí", onPress: jest.fn() } }],
  ['carregant', { kind: 'loading', label: "S'està calculant l'índex…" }],
  ['amb resultat', forecast],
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

describe('SpotCard: la previsió del lloc (HU52)', () => {
  it('ensenya la millor franja, les hores amb el dia de cada nit i els factors de l’hora triada', async () => {
    await render(<SpotCard card={card(forecast, [])} />);
    expect(screen.getByText('Millor: nit de dc. 9, de 21:00 a 23:00 · 90/100')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Previsió hora a hora' })).toBeOnTheScreen();
    expect(screen.getByText('dt. 8')).toBeOnTheScreen();
    expect(screen.getByText('dc. 9')).toBeOnTheScreen();
    expect(screen.getByText("Per què a les 21:00 l'índex és 90")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('21:00: índex 45 de 100'));
    expect(screen.getByText("Per què a les 21:00 l'índex és 45")).toBeOnTheScreen();
  });
});
