import { render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { colors } from '@/core/theme/tokens';

import { HourlyChart } from '../HourlyChart';

type Hours = ComponentProps<typeof HourlyChart>['hours'];

const hour = (id: string, value: number, level: 'ras' | 'jus' | 'tap') =>
  ({
    id,
    label: id,
    date: id,
    value,
    level,
    isBest: false,
    factors: [],
    factorsTitle: '',
    accessibilityLabel: `${id}, ${value}`,
  }) as unknown as Hours[number];

async function renderSelected(value: number, level: 'ras' | 'jus' | 'tap') {
  await render(
    <HourlyChart
      hours={[hour('21', value, level)]}
      hoursLabel="Aquesta nit"
      timezoneLabel="Hora local"
      noHours="Sense hores"
      indexExplanation="Com es calcula l'índex"
      hoursTapHint="Toca una hora"
      hourA11yHint="Mostra l'índex d'aquesta hora"
      selectedHourId="21"
      onSelect={jest.fn()}
    />,
  );
}

describe('HourlyChart, l’hora triada', () => {
  it('no sembla més alta: la columna no es pinta, només l’etiqueta (TG-298)', async () => {
    await renderSelected(30, 'tap');
    expect(StyleSheet.flatten(screen.getByTestId('hour-bar-21').props.style)).not.toHaveProperty(
      'backgroundColor',
    );
    expect(screen.getByTestId('hour-label-21')).toHaveStyle({ backgroundColor: colors.vel });
  });

  it('amb la barra a la meitat o més, va dins de la barra, en nit', async () => {
    await renderSelected(68, 'jus');
    expect(screen.getByTestId('selected-hour-index')).toHaveStyle({ top: '32%' });
    expect(screen.getByText('68')).toHaveStyle({ color: colors.nit });
  });

  it('amb la barra baixa, va a sobre de la barra, del color de la franja', async () => {
    await renderSelected(20, 'tap');
    expect(screen.getByTestId('selected-hour-index')).toHaveStyle({ bottom: '20%' });
    expect(screen.getByText('20')).toHaveStyle({ color: colors.tap });
  });
});
