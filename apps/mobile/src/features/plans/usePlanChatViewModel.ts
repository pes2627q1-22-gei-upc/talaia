import type { MissatgePla } from '@talaia/shared';
import { useFocusEffect } from 'expo-router';
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, AppState } from 'react-native';

import { ApiError } from '@/core/api/httpClient';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useProfileQuery } from '@/features/profile/profileRepository';
import { elision } from '@/features/recommendations/recommendationsModel';

import {
  CHAT_PAGE,
  CHAT_POLL_MS,
  fromOthers,
  MESSAGE_MAX,
  mergeMessages,
  readCursor,
  sendErrorKey,
  shorten,
} from './chatModel';
import { plansRepository } from './plansRepository';

/** El que llegeix el lector de pantalla quan el sondeig porta missatges dels altres. */
export function newMessagesAnnouncement(t: TFunction, fresh: readonly MissatgePla[]): string {
  const [only] = fresh;
  if (fresh.length !== 1 || !only) return t('plans.chat.newMessages', { count: fresh.length });
  const text = shorten(only.text);
  const name = only.autor.nom?.trim();
  return name
    ? t('plans.chat.newMessage', { name, text, context: elision(name) })
    : t('plans.chat.newMessageNoName', { text });
}

/** Un missatge a punt per pintar. */
export type ChatRow = {
  id: string;
  text: string;
  mine: boolean;
  /** El nom de qui l'ha escrit, només quan canvia respecte de l'anterior i no és teu. */
  author: string | null;
  time: string;
  accessibilityLabel: string;
};

type LoadState = 'loading' | 'ready' | 'error' | 'missing';

/**
 * El xat d'un pla (`/pla/[id]/xat`, HU50, TG-304, ADR-0044). Demana els missatges nous cada
 * `CHAT_POLL_MS` mentre la pantalla té el focus i l'app és en primer pla: cada consulta es
 * programa quan acaba l'anterior (`setTimeout`, mai `setInterval`), amb un `AbortController`, i el
 * rearmament és al `finally`. «Carrega els anteriors» llegeix l'historial cap enrere. Els
 * missatges dels altres que porta el sondeig s'anuncien al lector de pantalla.
 */
export function usePlanChatViewModel(planId: string) {
  const { t, i18n } = useTranslation();
  const { user } = useAuthViewModel();
  const profile = useProfileQuery(user?.id);
  const me = profile.data?.id;
  const [messages, setMessages] = useState<MissatgePla[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // L'última `dataCreacio` llegida pel sondeig: el cursor de la consulta següent (`readCursor`).
  const latest = useRef<string | undefined>(undefined);
  // Els `id` que ja hi són, per saber què porta de nou cada sondeig sense esperar a pintar.
  const known = useRef(new Set<string>());
  // El que ha portat el sondeig i encara no s'ha anunciat: espera el perfil i el primer pla.
  const pending = useRef<MissatgePla[]>([]);
  // El sondeig no es torna a engegar quan arriba el perfil o canvia l'idioma: ho llegeix d'aquí.
  const announce = useRef<() => void>(() => undefined);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    announce.current = () => {
      if (me === undefined || AppState.currentState !== 'active') return;
      const fresh = fromOthers(pending.current, me);
      pending.current = [];
      if (fresh.length > 0) {
        AccessibilityInfo.announceForAccessibility(newMessagesAnnouncement(t, fresh));
      }
    };
    announce.current();
  }, [me, t]);

  const add = useCallback((incoming: MissatgePla[]) => {
    for (const message of incoming) known.current.add(message.id);
    setMessages((current) => mergeMessages(current, incoming));
  }, []);

  useFocusEffect(
    useCallback(() => {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let controller: AbortController | undefined;
      let first = latest.current === undefined;

      const tick = async () => {
        timer = undefined;
        controller = new AbortController();
        try {
          const batch = await plansRepository.messages(
            planId,
            latest.current ? { des: latest.current } : {},
            controller.signal,
          );
          if (stopped) return;
          // La primera càrrega és l'historial: no s'anuncia.
          if (!first) {
            pending.current.push(...batch.filter((message) => !known.current.has(message.id)));
          }
          add(batch);
          announce.current();
          latest.current = readCursor(latest.current, batch);
          if (first) {
            setHasOlder(batch.length >= CHAT_PAGE);
            setState('ready');
            first = false;
          }
        } catch (error) {
          if (stopped) return;
          if (error instanceof ApiError && error.status === 404) {
            setState('missing');
            stopped = true;
          } else if (first) {
            setState('error');
            stopped = true;
          }
          // Si ja hi ha missatges, una consulta que falla no amaga res: la següent ho torna a provar.
        } finally {
          controller = undefined;
          if (!stopped && AppState.currentState === 'active') {
            timer = setTimeout(() => void tick(), CHAT_POLL_MS);
          }
        }
      };

      void tick();
      const subscription = AppState.addEventListener('change', (status) => {
        if (stopped) return;
        if (status === 'active') {
          announce.current();
          if (!timer && !controller) void tick();
        } else {
          clearTimeout(timer);
          timer = undefined;
        }
      });
      return () => {
        stopped = true;
        clearTimeout(timer);
        controller?.abort();
        subscription.remove();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `retryKey` torna a engegar el sondeig després d'un error
    }, [planId, add, retryKey]),
  );

  const loadOlder = async () => {
    const oldest = messages[0];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    setOlderFailed(false);
    try {
      const batch = await plansRepository.messages(planId, { abans: oldest.id });
      add(batch);
      setHasOlder(batch.length >= CHAT_PAGE);
    } catch {
      setOlderFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async () => {
    const sent = draft;
    const text = sent.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    try {
      add([await plansRepository.sendMessage(planId, text)]);
      // Si mentre s'enviava ja s'ha començat a escriure el següent, no s'esborra.
      setDraft((current) => (current === sent ? '' : current));
    } catch (error) {
      setSendError(t(sendErrorKey(error)));
    } finally {
      setSending(false);
    }
  };

  const locale = i18n.resolvedLanguage ?? 'ca';
  const clock = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
    [locale],
  );
  const dated = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    [locale],
  );
  const today = new Date().toDateString();
  const rows: ChatRow[] = messages.map((message, index) => {
    const mine = me !== undefined && message.autor.perfilId === me;
    const date = new Date(message.dataCreacio);
    const time = (date.toDateString() === today ? clock : dated).format(date);
    const name = message.autor.nom?.trim() || t('plans.detail.noName');
    const sameAuthor = messages[index - 1]?.autor.perfilId === message.autor.perfilId;
    return {
      id: message.id,
      text: message.text,
      mine,
      author: mine || sameAuthor ? null : name,
      time,
      accessibilityLabel: t(mine ? 'plans.chat.mineA11y' : 'plans.chat.otherA11y', {
        name,
        text: message.text,
        time,
      }),
    };
  });

  // Sense el teu `Perfil.id` no se sap quins missatges són teus: no es pinten fins que arriba.
  const shownState: LoadState =
    state !== 'ready' || me !== undefined
      ? state
      : profile.isError && !profile.isFetching
        ? 'error'
        : 'loading';

  return {
    title: t('plans.chat.title'),
    back: {
      to: t('plans.detail.title'),
      fallback: { pathname: '/pla/[id]' as const, params: { id: planId } },
    },
    state: shownState,
    error: {
      title: t('plans.chat.errorTitle'),
      action: {
        label: t('plans.list.retry'),
        onPress: () => {
          if (state === 'error') {
            setState('loading');
            setRetryKey((key) => key + 1);
          }
          if (profile.isError) void profile.refetch();
        },
      },
    },
    missing: {
      title: t('plans.detail.missingTitle'),
      message: t('plans.detail.missingMessage'),
    },
    empty: t('plans.chat.empty'),
    rows,
    older: hasOlder
      ? {
          label: t(olderFailed ? 'plans.list.retry' : 'plans.chat.older'),
          error: olderFailed ? t('plans.chat.olderError') : null,
          loading: loadingOlder,
          onPress: () => void loadOlder(),
        }
      : undefined,
    composer: {
      label: t('plans.chat.inputLabel'),
      placeholder: t('plans.chat.placeholder'),
      value: draft,
      maxLength: MESSAGE_MAX,
      onChange: (value: string) => {
        setDraft(value);
        if (sendError) setSendError(null);
      },
      sendLabel: t('plans.chat.send'),
      canSend: draft.trim().length > 0 && !sending,
      onSend: () => void send(),
      error: sendError,
    },
  };
}
