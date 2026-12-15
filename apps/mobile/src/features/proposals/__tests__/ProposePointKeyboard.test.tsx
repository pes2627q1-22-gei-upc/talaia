import { fireEvent, render, screen } from '@testing-library/react-native';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { ProposePointScreen } from '../ProposePointScreen';

jest.mock('expo-router', () => ({
  useRouter: jest.fn(() => ({ back: jest.fn() })),
  usePreventRemove: jest.fn(() => jest.fn()),
  router: { back: jest.fn() },
}));
jest.mock('expo-haptics');

// El `TextInput` dels tests no té `focus`: el camp simulat l'exposa al `ref` i apunta quin ha rebut
// el focus.
const mockFocused: string[] = [];
jest.mock('@/shared/ui/TextField', () => {
  const { useImperativeHandle } = jest.requireActual<typeof import('react')>('react');
  const { TextInput } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    TextField: ({
      ref,
      label,
      ...rest
    }: { ref?: React.Ref<{ focus: () => void }>; label: string } & Record<string, unknown>) => {
      useImperativeHandle(ref, () => ({ focus: () => mockFocused.push(label) }));
      return <TextInput accessibilityLabel={label} {...rest} />;
    },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

function renderScreen() {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <SafeAreaProvider initialMetrics={METRICS}>
        <QueryWrapper>{children}</QueryWrapper>
      </SafeAreaProvider>
    );
  }
  return render(<ProposePointScreen lat="42.0112" lon="1.3089" />, { wrapper: Wrapper });
}

describe('ProposePointScreen: teclat (TG-215)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    mockFocused.length = 0;
  });

  it('«Següent» passa del nom al municipi i del municipi a la descripció, sense tancar el teclat', async () => {
    await renderScreen();
    const name = screen.getByLabelText('Nom');
    const municipality = screen.getByLabelText('Municipi');
    expect(name).toHaveProp('submitBehavior', 'submit');
    expect(municipality).toHaveProp('submitBehavior', 'submit');

    await fireEvent(name, 'submitEditing');
    expect(mockFocused).toEqual(['Municipi']);
    await fireEvent(municipality, 'submitEditing');
    expect(mockFocused).toEqual(['Municipi', 'Descripció']);
  });
});
