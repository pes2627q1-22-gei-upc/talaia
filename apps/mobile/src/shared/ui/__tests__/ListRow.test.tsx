import { fireEvent, render, screen } from '@testing-library/react-native';
import { processColor } from 'react-native';

import { ThemeProvider } from '@/core/theme/theme';
import { colors, colorsVermell } from '@/core/theme/tokens';

import { ListCard, ListRow } from '../ListRow';

jest.mock('expo-brightness', () => ({
  getBrightnessAsync: jest.fn().mockResolvedValue(0.5),
  setBrightnessAsync: jest.fn().mockResolvedValue(undefined),
  isUsingSystemBrightnessAsync: jest.fn().mockResolvedValue(true),
  restoreSystemBrightnessAsync: jest.fn().mockResolvedValue(undefined),
}));

const icon = { uri: 'icon.svg' };
const json = () => JSON.stringify(screen.toJSON());
const tint = (color: string) => `"tintColor":${String(processColor(color))}`;

describe('ListRow', () => {
  it('amb detall, el lector de pantalla llegeix el títol i el valor, i en prémer-la obre', async () => {
    const onPress = jest.fn();
    await render(
      <ListRow icon={icon} title="Els meus plans" detail="2 propers" onPress={onPress} />,
    );
    expect(screen.getByText('2 propers')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Els meus plans, 2 propers' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    // La icona en `pedra` i la fletxa en `boira`.
    expect(json()).toContain(tint(colors.pedra));
    expect(json()).toContain(tint(colors.boira));
  });

  it('sense detall, només el títol', async () => {
    await render(<ListRow icon={icon} title="Tutorial" onPress={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Tutorial' })).toBeOnTheScreen();
  });

  it('amb interruptor, la fila no es prem i l’interruptor porta el títol', async () => {
    const onValueChange = jest.fn();
    await render(<ListRow icon={icon} title="Mode nit" toggle={{ value: false, onValueChange }} />);
    expect(screen.queryByRole('button')).toBeNull();
    await fireEvent.press(screen.getByRole('switch', { name: 'Mode nit' }));
    expect(onValueChange).toHaveBeenCalledWith(true);
    expect(json()).not.toContain(tint(colors.boira));
  });

  it('una acció de perill va en `perill`, sense fletxa, i desactivada no es prem', async () => {
    const onPress = jest.fn();
    await render(<ListRow icon={icon} title="Tanca la sessió" onPress={onPress} danger disabled />);
    const row = screen.getByRole('button', { name: 'Tanca la sessió' });
    expect(row).toBeDisabled();
    expect(screen.getByText('Tanca la sessió')).toHaveStyle({ color: colors.perill });
    expect(json()).toContain(tint(colors.perill));
    expect(json()).not.toContain(tint(colors.boira));
    await fireEvent.press(row);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('en mode nit, la icona i el detall van amb la paleta vermella', async () => {
    await render(
      <ThemeProvider name="vermell">
        <ListRow icon={icon} title="Idioma" detail="Català" onPress={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByText('Català')).toHaveStyle({ color: colorsVermell.boira });
    expect(json()).toContain(tint(colorsVermell.pedra));
  });
});

describe('ListCard', () => {
  it('posa les files en una targeta, amb una línia només entre fila i fila', async () => {
    await render(
      <ListCard>
        <ListRow icon={icon} title="Idioma" onPress={jest.fn()} />
        {null}
        <ListRow icon={icon} title="Mode nit" toggle={{ value: true, onValueChange: jest.fn() }} />
        <ListRow icon={icon} title="Tanca la sessió" onPress={jest.fn()} danger />
      </ListCard>,
    );
    const card = screen.toJSON() as unknown as { props: { style: object }; children: unknown[] };
    expect(card.props.style).toMatchObject({
      backgroundColor: colors.card,
      borderColor: colors.linia,
      borderWidth: 1,
    });
    // Tres files i dues línies: el `null` no compta.
    expect(card.children).toHaveLength(5);
  });
});
