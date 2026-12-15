import { useEffect, useRef, useState } from 'react';

import { ModeracioApiError } from './moderacioApi';

type Item = { id: string };
type Config<T extends Item, S extends string> = {
  fetcher: (token: string, signal?: AbortSignal) => Promise<T[]>;
  decide: (token: string, id: string, decision: { estat: S }) => Promise<unknown>;
  loadError: string;
  unavailable: string;
  success: (item: T, estat: S) => string;
};

export function useModerationQueue<T extends Item, S extends string>(
  config: Config<T, S>,
  accessToken: string,
  active: boolean,
  onAccessDenied: () => void,
) {
  const token = useRef(accessToken);
  token.current = accessToken;
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [target, setTarget] = useState<{ item: T; estat: S } | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  function reload() {
    setTarget(null);
    setActionError('');
    setAttempt((value) => value + 1);
  }

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setItems(null);
    setError('');
    void config
      .fetcher(token.current, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setItems(result);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ModeracioApiError && (cause.status === 401 || cause.status === 403)) {
          onAccessDenied();
        } else {
          setError(config.loadError);
        }
      });
    return () => controller.abort();
  }, [active, attempt, config, onAccessDenied]);

  useEffect(() => {
    if (!active && !pendingRef.current) setTarget(null);
  }, [active]);

  function open(item: T, estat: S, trigger: HTMLButtonElement) {
    triggerRef.current = trigger;
    setNotice('');
    setActionError('');
    setTarget({ item, estat });
  }

  function cancel() {
    if (pendingRef.current) return;
    setTarget(null);
    setActionError('');
    triggerRef.current?.focus();
  }

  async function confirm() {
    if (!target || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setActionError('');
    setNotice('');
    try {
      await config.decide(token.current, target.item.id, { estat: target.estat });
      setItems((current) => current?.filter((item) => item.id !== target.item.id) ?? null);
      setNotice(config.success(target.item, target.estat));
      setTarget(null);
    } catch (cause) {
      if (cause instanceof ModeracioApiError && (cause.status === 401 || cause.status === 403)) {
        onAccessDenied();
      } else if (
        cause instanceof ModeracioApiError &&
        (cause.status === 404 || cause.status === 409)
      ) {
        setNotice(config.unavailable);
        reload();
      } else {
        setActionError(
          'No s’ha pogut confirmar l’acció. Torna a carregar la cua abans de reintentar-ho.',
        );
      }
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return {
    items,
    error,
    notice,
    actionError,
    target,
    pending,
    attempt,
    reload,
    open,
    cancel,
    confirm,
  };
}
