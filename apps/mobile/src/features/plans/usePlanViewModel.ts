import type { ParticipantPla } from '@talaia/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Share } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import { originBack, type OriginKey } from '@/core/navigation/origin';
import { openSky, skyParamsForEvent } from '@/features/arView/skyRoute';
import { useEventQuery } from '@/features/event/eventRepository';
import { nightOf, shortNight } from '@/features/explore/exploreModel';
import { directionsUrl } from '@/features/point/pointModel';
import { usePointDetailQuery } from '@/features/point/pointRepository';

import { isPlanFinished, planRow } from './planModel';
import { plansRepository, usePlanParticipantsQuery, usePlanQuery } from './plansRepository';
import { planDeparture, planTitle } from './usePlansViewModel';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Nits que falten de `today` a `night` (totes dues `YYYY-MM-DD`): 0 si és aquesta nit. */
export function nightsUntil(night: string, today: string): number {
  return Math.round((Date.parse(`${night}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / DAY_MS);
}

/** Una persona del pla, amb els textos ja posats. */
export type PlanPerson = { id: string; name: string; role: string | null };

/**
 * La fitxa del pla (`/pla/[id]`, pantalla 14, TG-303): el pla per al creador i per als participants
 * (HU50, ADR-0044). Diu quan és, qui hi va i com arribar-hi. El creador en comparteix el codi i
 * l'edita (`/pla/[id]/edita`, TG-161); un participant només el llegeix. «Xat del pla» obre
 * `/pla/[id]/xat` (TG-304). «Apunta al cel» (TG-247) obre la vista (TG-246) amb l'objectiu del
 * fenomen del pla. El calendari encara no hi és.
 */
export function usePlanViewModel(planId: string, origin?: OriginKey) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const query = usePlanQuery(planId);
  const plan = query.data;
  // «Apunta al cel»: què buscar surt del detall del fenomen del pla. Sense fenomen (cel estrellat)
  // no hi ha cap objectiu, i en un pla acabat ja no cal: la fila no surt.
  const eventId = plan?.esdevenimentId ?? '';
  const event = useEventQuery(eventId, i18n.resolvedLanguage ?? 'ca', !!eventId).data;
  const sky =
    plan && eventId && event?.id === eventId && !isPlanFinished(plan)
      ? skyParamsForEvent(event)
      : null;
  const creator = plan?.rol === 'creador';
  const participants = usePlanParticipantsQuery(planId, plan !== undefined);
  // Les coordenades per a «Com arribar»: un punt retirat ja no en té.
  const point = usePointDetailQuery(plan?.punt.publicat ? plan.punt.id : '').data;

  const [code, setCode] = useState<string>();
  const [codeVisible, setCodeVisible] = useState(false);
  const [codeFailed, setCodeFailed] = useState(false);
  const [peopleVisible, setPeopleVisible] = useState(false);

  const state = plan
    ? ('ready' as const)
    : query.isPending
      ? ('loading' as const)
      : query.error instanceof ApiError && query.error.status === 404
        ? ('missing' as const)
        : ('error' as const);

  const row = plan ? planRow(plan, new Map()) : undefined;
  const title = row ? planTitle(t, row) : '';
  const night = plan ? nightOf(new Date(plan.dataHoraInici)) : undefined;
  const nights = night ? nightsUntil(night, nightOf(new Date())) : 0;

  const loadCode = async () => {
    setCodeFailed(false);
    try {
      setCode((await plansRepository.shareCode(planId)).codi);
    } catch {
      setCodeFailed(true);
    }
  };

  const people: PlanPerson[] = (participants.data ?? []).map((person: ParticipantPla) => ({
    id: person.perfilId,
    name: person.nom?.trim() || t('plans.detail.noName'),
    role: person.rol === 'creador' ? t('plans.detail.organizer') : null,
  }));
  // Qui hi va, creador inclòs: és qui pot llegir i escriure al xat (ADR-0044).
  const peopleCount = participants.data
    ? t('plans.detail.peopleCount', { count: people.length })
    : undefined;

  return {
    state,
    title: t('plans.detail.title'),
    back: origin
      ? originBack(origin, t)
      : { to: t('plans.list.title'), fallback: '/plans' as const },
    error: {
      title: t('plans.detail.errorTitle'),
      action: { label: t('plans.list.retry'), onPress: () => void query.refetch() },
    },
    missing: {
      title: t('plans.detail.missingTitle'),
      message: t('plans.detail.missingMessage'),
    },
    heading: title,
    night: night ? t('plans.detail.night', { date: shortNight(t, night) }) : '',
    countdown: plan
      ? isPlanFinished(plan)
        ? t('plans.detail.finished')
        : nights <= 0
          ? t('plans.detail.tonight')
          : t('plans.detail.nightsLeft', { count: nights })
      : '',
    departure: row ? (row.retired ? t('plans.list.retired') : planDeparture(t, row)) : '',
    /** «Edita» a la capçalera: només el creador. */
    edit: creator
      ? {
          label: t('plans.detail.edit'),
          onPress: () => router.push({ pathname: '/pla/[id]/edita', params: { id: planId } }),
        }
      : undefined,
    pointRow: plan?.punt.publicat
      ? {
          title: plan.punt.nom,
          detail: plan.punt.municipi,
          onPress: () =>
            router.push({ pathname: '/punt/[id]', params: { id: plan.punt.id, des: 'pla' } }),
        }
      : undefined,
    skyRow: sky ? { title: t('event.pointSky'), onPress: () => openSky(sky) } : undefined,
    peopleRow: {
      title: t('plans.detail.people'),
      detail: peopleCount,
      onPress: () => setPeopleVisible(true),
    },
    chatRow: {
      title: t('plans.detail.chat'),
      detail: peopleCount,
      onPress: () => router.push({ pathname: '/pla/[id]/xat', params: { id: planId } }),
    },
    codeRow: creator
      ? {
          title: t('plans.detail.code'),
          detail: code,
          onPress: () => {
            setCodeVisible(true);
            if (!code) void loadCode();
          },
        }
      : undefined,
    directions: point
      ? {
          label: t('plans.detail.directions'),
          onPress: () =>
            void Linking.openURL(directionsUrl(point.lat, point.lon, Platform.OS)).catch(() =>
              Alert.alert(t('point.mapsErrorTitle'), t('point.mapsErrorMessage')),
            ),
        }
      : undefined,
    codeSheet: {
      visible: codeVisible,
      title: t('plans.detail.code'),
      closeLabel: t('plans.detail.close'),
      onClose: () => setCodeVisible(false),
      code,
      codeA11y: code ? t('plans.detail.codeA11y', { code: code.split('').join(' ') }) : undefined,
      message: t('plans.detail.codeMessage'),
      failed: codeFailed,
      errorTitle: t('plans.detail.codeError'),
      retry: { label: t('plans.list.retry'), onPress: () => void loadCode() },
      share: code
        ? {
            label: t('plans.detail.shareCode'),
            onPress: () =>
              void Share.share({ message: t('plans.detail.shareMessage', { title, code }) }),
          }
        : undefined,
    },
    peopleSheet: {
      visible: peopleVisible,
      title: t('plans.detail.people'),
      closeLabel: t('plans.detail.close'),
      onClose: () => setPeopleVisible(false),
      state: participants.isPending
        ? ('loading' as const)
        : participants.isError
          ? ('error' as const)
          : ('ready' as const),
      people,
      errorTitle: t('plans.detail.peopleError'),
      retry: { label: t('plans.list.retry'), onPress: () => void participants.refetch() },
    },
  };
}
