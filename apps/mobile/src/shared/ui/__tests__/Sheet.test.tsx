import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Platform, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { motion, typography } from '@/core/theme/tokens';

import { Sheet } from '../Sheet';

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

function sheet(visible: boolean, onClose = jest.fn()) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <Sheet visible={visible} onClose={onClose} title="Franja horària" closeLabel="Fet">
        <Text>Contingut</Text>
      </Sheet>
    </SafeAreaProvider>
  );
}

const renderSheet = (visible: boolean, onClose = jest.fn()) => render(sheet(visible, onClose));

describe('Sheet', () => {
  it('tancat, no hi ha res', async () => {
    await renderSheet(false);
    expect(screen.queryByText('Franja horària')).toBeNull();
  });

  it('obert, mostra el títol i el contingut, i es tanca tocant fora', async () => {
    const onClose = jest.fn();
    await renderSheet(true, onClose);
    expect(screen.getByRole('header', { name: 'Franja horària' })).toBeOnTheScreen();
    expect(screen.getByText('Contingut')).toBeOnTheScreen();

    // El full és modal per a VoiceOver: el fons hi queda amagat, però es pot tocar.
    await fireEvent.press(screen.getByRole('button', { name: 'Fet', includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('amb `titleVariant="title"`, el títol és el gran (TG-316, pantalla 06)', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet
          visible
          onClose={jest.fn()}
          title="Què vols veure?"
          closeLabel="Tanca"
          titleVariant="title"
        >
          <Text>Contingut</Text>
        </Sheet>
      </SafeAreaProvider>,
    );
    expect(screen.getByRole('header', { name: 'Què vols veure?' })).toHaveStyle(typography.title);
  });

  it('en tancar-se, fa la sortida i després desapareix', async () => {
    jest.useFakeTimers();
    const view = await renderSheet(true);
    await view.rerender(sheet(false));
    expect(screen.getByText('Contingut')).toBeOnTheScreen();

    await act(() => jest.advanceTimersByTime(motion.base + 100));
    expect(screen.queryByText('Contingut')).toBeNull();
    jest.useRealTimers();
  });

  it('a Android, avisa amb onClosed quan el full ja ha desaparegut', async () => {
    const platform = Platform.OS;
    Platform.OS = 'android';
    jest.useFakeTimers();
    const onClosed = jest.fn();
    const closable = (visible: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet
          visible={visible}
          onClose={jest.fn()}
          onClosed={onClosed}
          title="Fotos"
          closeLabel="Tanca"
        >
          <Text>Contingut</Text>
        </Sheet>
      </SafeAreaProvider>
    );
    const view = await render(closable(true));
    await view.rerender(closable(false));
    expect(onClosed).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(motion.base + 100));
    expect(onClosed).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
    Platform.OS = platform;
  });

  it('el botó enrere d’Android demana tancar el full', async () => {
    const onClose = jest.fn();
    await renderSheet(true, onClose);
    await fireEvent(screen.getByText('Contingut'), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('el gest d’escapament del lector de pantalla demana tancar el full', async () => {
    const onClose = jest.fn();
    await renderSheet(true, onClose);
    await fireEvent(screen.getByText('Contingut'), 'accessibilityEscape');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ios', 'padding'],
    ['android', undefined],
  ] as const)(
    'a %s, el contingut va dins d’un KeyboardAvoidingView (%s): el teclat no tapa el full',
    async (os, behavior) => {
      const platform = Platform.OS;
      Platform.OS = os;
      try {
        // El component de debò no passa `behavior` a la vista: un doble diu amb què s'ha creat.
        const avoiding = jest.fn(({ children }: { children: React.ReactNode }) => (
          <View testID="keyboard-avoiding">{children}</View>
        ));
        // El mateix objecte que llegeix `Sheet` (un `import * as` en faria una còpia).
        const reactNative = jest.requireActual<typeof import('react-native')>('react-native');
        const spy = jest
          .spyOn(reactNative, 'KeyboardAvoidingView', 'get')
          .mockReturnValue(avoiding as unknown as typeof reactNative.KeyboardAvoidingView);
        await renderSheet(true);
        expect(avoiding).toHaveBeenCalledWith(
          expect.objectContaining({ behavior, style: { flex: 1, justifyContent: 'flex-end' } }),
          undefined,
        );
        // El títol i el contingut del full hi són a dins.
        const wrapper = screen.getByTestId('keyboard-avoiding', { includeHiddenElements: true });
        expect(within(wrapper).getByText('Contingut')).toBeOnTheScreen();
        const header = within(wrapper).getByRole('header', { name: 'Franja horària' });
        expect(header).toBeOnTheScreen();
        // El panell va al flux, al final: amb `position: 'absolute'`, el `padding` no el mouria.
        const panel = header.parent;
        expect(panel?.props.accessibilityViewIsModal).toBe(true);
        expect(panel).not.toHaveStyle({ position: 'absolute' });
        // I s'encongeix si no hi cap (teclat obert en un iPhone petit) en lloc de sortir per dalt.
        expect(panel).toHaveStyle({ flexShrink: 1 });
        spy.mockRestore();
      } finally {
        Platform.OS = platform;
      }
    },
  );

  it('amb `scrollable`, el contingut es pot desplaçar si no hi cap; sense, no hi ha ScrollView', async () => {
    const content = (scrollable: boolean) => (
      <SafeAreaProvider initialMetrics={METRICS}>
        <Sheet
          visible
          onClose={jest.fn()}
          title="Desa com a mirador"
          closeLabel="Tanca"
          scrollable={scrollable}
        >
          <Text>Contingut</Text>
        </Sheet>
      </SafeAreaProvider>
    );
    const { rerender } = await render(content(true));
    const scroll = screen.getByText('Contingut').parent?.parent;
    expect(scroll?.type).toBe('RCTScrollView');
    expect(scroll).toHaveProp('keyboardShouldPersistTaps', 'handled');
    expect(scroll).toHaveStyle({ flexShrink: 1 });
    await rerender(content(false));
    expect(screen.getByText('Contingut').parent?.parent?.type).not.toBe('RCTScrollView');
  });
});
