import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useRouter } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { spacing } from '@/core/theme/tokens';

import { apiPost } from '@/core/api/httpClient';
import i18n from '@/core/i18n';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { ProposePointScreen } from '../ProposePointScreen';
import { proposalConfirmation } from '../proposalConfirmation';
import { proposalDraft } from '../proposalDraft';

jest.mock('@/core/api/httpClient', () => ({
  ...jest.requireActual('@/core/api/httpClient'),
  apiPost: jest.fn(),
}));
jest.mock('expo-router', () => ({
  useRouter: jest.fn(),
  usePreventRemove: jest.fn(() => jest.fn()),
  router: { back: jest.fn() },
}));
jest.mock('expo-haptics');

const back = jest.fn();
jest.mocked(useRouter).mockReturnValue({ back } as unknown as ReturnType<typeof useRouter>);

const METRICS = {
  frame: { x: 0, y: 0, width: 393, height: 852 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

function renderScreen(params: { lat?: string; lon?: string } = { lat: '42.0112', lon: '1.3089' }) {
  const QueryWrapper = createQueryWrapper();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <SafeAreaProvider initialMetrics={METRICS}>
        <QueryWrapper>{children}</QueryWrapper>
      </SafeAreaProvider>
    );
  }
  return render(<ProposePointScreen {...params} />, { wrapper: Wrapper });
}

describe('ProposePointScreen (TG-215)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ca');
    jest.mocked(apiPost).mockReset();
    back.mockClear();
  });

  afterEach(() => {
    proposalConfirmation.reset();
    proposalDraft.clear();
  });

  it('ensenya el lloc, els camps, l’avís del moderador i el botó desactivat', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: "Nou punt d'observació" })).toBeOnTheScreen();
    expect(screen.getByText('Lat 42,0112 · Lon 1,3089')).toBeOnTheScreen();
    expect(screen.getByText('Canvia el lloc')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nom')).toBeOnTheScreen();
    expect(screen.getByLabelText('Municipi')).toBeOnTheScreen();
    expect(screen.getByLabelText('Descripció')).toBeOnTheScreen();
    expect(screen.getByText('0/1000')).toBeOnTheScreen();
    expect(screen.getByText('La revisarà un moderador abans que surti al mapa.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Envia la proposta' })).toBeDisabled();
  });

  it('deixa sota el botó l’inset de la zona segura i un marge, perquè no quedi tallat', async () => {
    await renderScreen();
    const scroll = screen.getByTestId('propose-point-scroll');
    const style = Object.assign({}, ...[scroll.props.contentContainerStyle].flat());
    expect(style).toMatchObject({ paddingBottom: METRICS.insets.bottom + spacing.lg });
    // El botó és dins del contingut que es desplaça, no fixat a sota.
    expect(within(scroll).getByRole('button', { name: 'Envia la proposta' })).toBeOnTheScreen();
  });

  it('amb tots els camps plens, el botó s’activa', async () => {
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Mirador del Puig');
    await fireEvent.changeText(screen.getByLabelText('Municipi'), 'Tavertet');
    await fireEvent.changeText(screen.getByLabelText('Descripció'), 'Cingle');
    expect(screen.getByText('6/1000')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Envia la proposta' })).toBeEnabled();
  });

  it('mentre s’envia, el botó enrere queda desactivat', async () => {
    jest.mocked(apiPost).mockReturnValue(new Promise(() => undefined));
    await renderScreen();
    expect(screen.getByRole('button', { name: 'Enrere' })).toBeEnabled();
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Mirador del Puig');
    await fireEvent.changeText(screen.getByLabelText('Municipi'), 'Tavertet');
    await fireEvent.changeText(screen.getByLabelText('Descripció'), 'Cingle');
    await fireEvent.press(screen.getByRole('button', { name: 'Envia la proposta' }));
    expect(screen.getByRole('button', { name: 'Enrere' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Enrere' }));
    expect(back).not.toHaveBeenCalled();
  });

  it('un camp buit avisa quan perd el focus', async () => {
    await renderScreen();
    await fireEvent(screen.getByLabelText('Nom'), 'blur');
    expect(screen.getByRole('alert')).toHaveTextContent('Omple aquest camp.');
  });

  it('sense coordenades, un missatge i cap formulari', async () => {
    await renderScreen({});
    expect(screen.getByText('No sabem quin lloc vols proposar')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Nom')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Torna al mapa' }));
    expect(back).toHaveBeenCalled();
  });

  it('amb un lloc de fora de Catalunya, l’avís i «Torna al mapa», sense formulari', async () => {
    await renderScreen({ lat: '41.6488', lon: '-0.8891' });
    expect(screen.getByText('Aquest lloc és fora de Catalunya')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Nom')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Envia la proposta' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Torna al mapa' }));
    expect(back).toHaveBeenCalled();
  });

  it('en castellà i en anglès', async () => {
    await i18n.changeLanguage('es');
    const { unmount } = await renderScreen();
    expect(screen.getByRole('button', { name: 'Enviar la propuesta' })).toBeOnTheScreen();
    unmount();
    await i18n.changeLanguage('en');
    await renderScreen();
    expect(screen.getByRole('button', { name: 'Send suggestion' })).toBeOnTheScreen();
    expect(screen.getByText('Lat 42.0112 · Lon 1.3089')).toBeOnTheScreen();
  });
});
