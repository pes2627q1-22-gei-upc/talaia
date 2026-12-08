import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/core/i18n';
import { ThemeProvider } from '@/core/theme/theme';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { createQueryWrapper } from '@/test-utils/queryWrapper';

import { AchievementCelebration } from '../AchievementCelebration';
import { achievementsRepository } from '../achievementsRepository';

jest.mock('@/features/auth/useAuthViewModel', () => ({ useAuthViewModel: jest.fn() }));
jest.mock('../achievementsRepository', () => ({
  achievementsRepository: { trophies: jest.fn(), badges: jest.fn() },
}));
jest.mock('../AchievementsScreen', () => ({ AchievementIcon: () => null }));

it('mostra tots els noms i nivells i permet continuar', async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(useAuthViewModel).mockReturnValue({ user: { id: 'one' } } as never);
  jest
    .mocked(achievementsRepository.trophies)
    .mockResolvedValue([{ codi: 'observador', nom: 'Observador', icona: 'telescopi' }] as never);
  jest.mocked(achievementsRepository.badges).mockResolvedValue({
    insignies: [{ codi: 'petit_pas', nom: 'Un petit pas', icona: 'lluna' }],
  } as never);
  const onContinue = jest.fn();
  const QueryWrapper = createQueryWrapper();
  await render(
    <QueryWrapper>
      <ThemeProvider name="normal">
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 568 },
            insets: { top: 20, bottom: 0, left: 0, right: 0 },
          }}
        >
          <AchievementCelebration
            result={
              {
                trofeusNous: [{ familiaCodi: 'observador', nivell: 2 }],
                insigniesNoves: [{ codi: 'petit_pas', anyEdicio: null }],
              } as never
            }
            onContinue={onContinue}
          />
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>,
  );
  expect(await screen.findByText('Observador')).toBeOnTheScreen();
  expect(screen.getByText('Nivell 2')).toBeOnTheScreen();
  expect(screen.getByText('Un petit pas')).toBeOnTheScreen();
  expect(screen.getByLabelText('Trofeu, Observador, Nivell 2')).toBeOnTheScreen();
  expect(screen.getByLabelText('Insígnia, Un petit pas')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Continua' }));
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('permet continuar si falla la consulta dels noms després de desar', async () => {
  await i18n.changeLanguage('ca');
  jest.mocked(useAuthViewModel).mockReturnValue({ user: { id: 'one' } } as never);
  jest.mocked(achievementsRepository.trophies).mockRejectedValue(new Error('xarxa'));
  const onContinue = jest.fn();
  const QueryWrapper = createQueryWrapper();
  await render(
    <QueryWrapper>
      <ThemeProvider name="normal">
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 320, height: 568 },
            insets: { top: 20, bottom: 0, left: 0, right: 0 },
          }}
        >
          <AchievementCelebration
            result={
              {
                trofeusNous: [{ familiaCodi: 'observador', nivell: 1 }],
                insigniesNoves: [],
              } as never
            }
            onContinue={onContinue}
          />
        </SafeAreaProvider>
      </ThemeProvider>
    </QueryWrapper>,
  );
  expect(await screen.findByText('No s’han pogut carregar els assoliments')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Torna-ho a provar' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Continua' }));
  expect(onContinue).toHaveBeenCalledTimes(1);
});
