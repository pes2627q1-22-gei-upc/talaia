import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Interest, INTERESTS } from '@/features/explore/exploreModel';
import {
  askForLocationPermission,
  deferLocationPrompt,
  useCurrentPlaceQuery,
} from '@/features/explore/locationRepository';
import { usePushPermission } from '@/features/notifications/PushRegistrationProvider';

import { FIRST_RUN_STEPS, toggleInterest } from './onboardingModel';
import { useOnboardingActions } from './onboardingRepository';

/**
 * El primer cop (HU49, pantalles 02, 03 i 04): què t'agrada mirar, d'on surts i els avisos. Els
 * permisos són els de sempre: la ubicació, com Explora (`useCurrentPlaceQuery`), i les
 * notificacions, amb `usePushPermission()` (la #212). En acabar, l'app; a sobre, les pestanyes (04B).
 */
export function useFirstRunViewModel() {
  const { t } = useTranslation();
  const router = useRouter();
  const actions = useOnboardingActions();
  const place = useCurrentPlaceQuery(false);
  const { requestPermission } = usePushPermission();
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<Interest[]>([]);
  const [busy, setBusy] = useState(false);

  /** Espera el diàleg del sistema i continua, el respongui com el respongui. */
  const afterAsking = async (ask: () => Promise<unknown>, then: () => void) => {
    setBusy(true);
    try {
      await ask();
    } catch {
      // Sense permís (o si falla), es continua igual.
    } finally {
      setBusy(false);
      then();
    }
  };
  const finish = () => {
    void actions.finishFirstRun();
    router.replace('/');
  };

  return {
    step,
    total: FIRST_RUN_STEPS,
    progressLabel: t('onboarding.progress', { step: step + 1 }),
    busy,
    skip: {
      label: t('onboarding.skip'),
      onPress: () => {
        void actions.skip();
        router.replace('/');
      },
    },
    interests: {
      title: t('onboarding.interests.title'),
      message: t('onboarding.interests.message'),
      options: INTERESTS.map((key) => ({
        key,
        label: t(`onboarding.interests.options.${key}`),
        selected: interests.includes(key),
        onPress: () => setInterests((current) => toggleInterest(current, key)),
      })),
      continueLabel: t('onboarding.continue'),
      onContinue: () => {
        void actions.saveInterests(interests);
        setStep(1);
      },
    },
    origin: {
      title: t('onboarding.origin.title'),
      message: t('onboarding.origin.message'),
      useLocationLabel: t('onboarding.origin.useLocation'),
      // Només s'espera el diàleg del permís: la posició es llegeix de fons, i si tarda (o no arriba
      // mai), el tutorial no s'hi queda penjat (hotfix 1.1.2).
      onUseLocation: () =>
        void afterAsking(
          async () => {
            await askForLocationPermission();
            void place.refetch();
          },
          () => setStep(2),
        ),
      notNowLabel: t('onboarding.origin.notNow'),
      onNotNow: () => {
        deferLocationPrompt();
        setStep(2);
      },
    },
    alerts: {
      title: t('onboarding.alerts.title'),
      message: t('onboarding.alerts.message'),
      app: t('onboarding.alerts.exampleApp'),
      examples: [
        {
          title: t('onboarding.alerts.example1Title'),
          body: t('onboarding.alerts.example1Body'),
          when: t('onboarding.alerts.exampleNow'),
        },
        {
          title: t('onboarding.alerts.example2Title'),
          body: t('onboarding.alerts.example2Body'),
          when: t('onboarding.alerts.exampleAgo', { count: 2 }),
        },
      ],
      footer: t('onboarding.alerts.footer'),
      allowLabel: t('onboarding.alerts.allow'),
      onAllow: () => void afterAsking(requestPermission, finish),
      notNowLabel: t('onboarding.alerts.notNow'),
      onNotNow: finish,
    },
  };
}

export type FirstRunViewModel = ReturnType<typeof useFirstRunViewModel>;
