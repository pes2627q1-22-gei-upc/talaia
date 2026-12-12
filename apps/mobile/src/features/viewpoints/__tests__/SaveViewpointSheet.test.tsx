import { fireEvent, render, screen } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { fakeSaveViewpoint } from '@/test-utils/viewpointsMocks';

import { SaveViewpointSheet } from '../SaveViewpointSheet';
import type { SaveViewpointSheetModel } from '../useSaveViewpointViewModel';

function sheet(overrides: Partial<SaveViewpointSheetModel> = {}): SaveViewpointSheetModel {
  const base = fakeSaveViewpoint().sheet;
  return {
    ...base,
    visible: true,
    description: 'Posa-li un nom per trobar-lo al mapa. Només el veus tu.',
    ...overrides,
  };
}

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const wrapper = ({ children }: PropsWithChildren) => (
  <SafeAreaProvider initialMetrics={metrics}>{children}</SafeAreaProvider>
);

describe('SaveViewpointSheet (TG-311)', () => {
  it('ensenya el nom amb el comptador i «Desa», desactivat sense nom', async () => {
    const model = sheet();
    await render(<SaveViewpointSheet sheet={model} />, { wrapper });
    expect(screen.getByText('Desa com a mirador')).toBeOnTheScreen();
    expect(
      screen.getByText('Posa-li un nom per trobar-lo al mapa. Només el veus tu.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Nom del mirador')).toHaveProp('maxLength', 60);
    expect(screen.getByText('0/60')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Desa' })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Nom del mirador'), 'La Collada');
    expect(model.name.onChange).toHaveBeenCalledWith('La Collada');
  });

  it('desa amb el botó i amb la tecla del teclat', async () => {
    const model = sheet({ submit: { label: 'Desa', disabled: false, onPress: jest.fn() } });
    await render(<SaveViewpointSheet sheet={model} />, { wrapper });
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await fireEvent(screen.getByLabelText('Nom del mirador'), 'submitEditing');
    expect(model.submit.onPress).toHaveBeenCalledTimes(2);
  });

  it('ensenya l’error del camp i el general', async () => {
    const base = sheet();
    await render(
      <SaveViewpointSheet
        sheet={{
          ...base,
          name: { ...base.name, error: 'Ja tens un mirador amb aquest nom.' },
          error: 'Ja tens 50 miradors.',
        }}
      />,
      { wrapper },
    );
    expect(screen.getByText('Ja tens un mirador amb aquest nom.')).toBeOnTheScreen();
    expect(screen.getByText('Ja tens 50 miradors.')).toBeOnTheScreen();
  });
});
