import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '@/core/api/httpClient';

import { PLANS_KEY, plansRepository } from './plansRepository';

/** El text de l'error en unir-se, segons la resposta de `POST /plans/unir-se` (ADR-0044). */
export function joinErrorKey(error: unknown) {
  if (!(error instanceof ApiError)) return 'plans.join.error' as const;
  // Un codi amb un format que no és el d'un codi (400) tampoc no és de cap pla.
  if (error.status === 404 || error.status === 400) return 'plans.join.notFound' as const;
  if (error.status === 409) return 'plans.join.full' as const;
  if (error.status === 429) return 'plans.join.tooMany' as const;
  return 'plans.join.error' as const;
}

/**
 * «Uneix-te a un pla amb un codi» (Els meus plans, TG-303): un full amb el codi que ha passat el
 * creador. En unir-s'hi, les llistes es refresquen i s'obre la fitxa del pla quan el full ja ha
 * marxat (a iOS no es pot obrir una pantalla mentre el `Modal` encara hi és).
 */
export function useJoinPlanViewModel() {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinedId, setJoinedId] = useState<string>();

  const join = async () => {
    if (joining) return;
    if (!code.trim()) {
      setError(t('plans.join.empty'));
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const { plaId } = await plansRepository.join(code);
      await queryClient.invalidateQueries({ queryKey: PLANS_KEY });
      setJoinedId(plaId);
      setVisible(false);
      setCode('');
    } catch (err) {
      setError(t(joinErrorKey(err)));
    } finally {
      setJoining(false);
    }
  };

  return {
    openLabel: t('plans.join.open'),
    open: () => {
      setError(null);
      setVisible(true);
    },
    sheet: {
      visible,
      title: t('plans.join.title'),
      closeLabel: t('plans.detail.close'),
      onClose: () => {
        if (!joining) setVisible(false);
      },
      onClosed: () => {
        if (!joinedId) return;
        router.push({ pathname: '/pla/[id]', params: { id: joinedId } });
        setJoinedId(undefined);
      },
      message: t('plans.join.message'),
      label: t('plans.join.label'),
      code,
      onChangeCode: (value: string) => {
        setCode(value);
        if (error) setError(null);
      },
      error,
      submitLabel: t('plans.join.submit'),
      joining,
      onSubmit: () => void join(),
    },
  };
}
