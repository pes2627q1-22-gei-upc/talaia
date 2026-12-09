import { useEffect, useRef, useState } from 'react';
import type { DecisioModeracioPunt, PuntPendent } from '@talaia/shared';

import { getPuntsPendents, moderaPunt, ModeracioApiError } from './moderacioApi';

type Props = { accessToken: string; active: boolean; onAccessDenied: () => void };
type Target = { punt: PuntPendent; estat: DecisioModeracioPunt['estat'] };

export function ModeracioPunts({ accessToken, active, onAccessDenied }: Props) {
  const token = useRef(accessToken);
  token.current = accessToken;
  const [punts, setPunts] = useState<PuntPendent[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [target, setTarget] = useState<Target | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setPunts(null);
    setError('');
    void getPuntsPendents(token.current, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setPunts(result);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ModeracioApiError && (cause.status === 401 || cause.status === 403)) {
          onAccessDenied();
        } else {
          setError('No s’han pogut carregar els punts pendents. Torna-ho a provar.');
        }
      });
    return () => controller.abort();
  }, [active, attempt, onAccessDenied]);

  useEffect(() => {
    if (!active && !pendingRef.current) setTarget(null);
  }, [active]);

  useEffect(() => {
    if (!target || !active) return;
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !pendingRef.current) {
        event.preventDefault();
        setTarget(null);
        setActionError('');
        triggerRef.current?.focus();
      }
      if (event.key !== 'Tab') return;
      const buttons =
        dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      if (!buttons?.length) {
        event.preventDefault();
        return;
      }
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [target, active]);

  async function confirm() {
    if (!target || pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setActionError('');
    setNotice('');
    try {
      await moderaPunt(token.current, target.punt.id, { estat: target.estat });
      setPunts((current) => current?.filter((p) => p.id !== target.punt.id) ?? null);
      setNotice(
        target.estat === 'PUBLICAT'
          ? `${target.punt.nom} s’ha aprovat i publicat.`
          : `${target.punt.nom} s’ha rebutjat.`,
      );
      setTarget(null);
    } catch (cause) {
      if (cause instanceof ModeracioApiError && (cause.status === 401 || cause.status === 403)) {
        onAccessDenied();
      } else if (
        cause instanceof ModeracioApiError &&
        (cause.status === 404 || cause.status === 409)
      ) {
        setTarget(null);
        setNotice('El punt ja no està disponible per moderar. Es tornarà a carregar la cua.');
        setAttempt((value) => value + 1);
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

  return (
    <section aria-labelledby="moderacio-heading">
      <h2 id="moderacio-heading">Moderació</h2>
      <h3>Punts proposats</h3>
      {notice ? (
        <p className="admin-message" role="status">
          {notice}
        </p>
      ) : null}
      {punts === null && !error ? (
        <p className="admin-state" role="status">
          Carregant punts pendents…
        </p>
      ) : null}
      {error ? (
        <div>
          <p className="admin-message" role="alert">
            {error}
          </p>
          <button type="button" onClick={() => setAttempt((value) => value + 1)}>
            Torna-ho a provar
          </button>
        </div>
      ) : null}
      {punts?.length === 0 ? (
        <p className="admin-state" role="status">
          No hi ha punts pendents de moderació.
        </p>
      ) : null}
      {punts?.map((punt) => (
        <article className="moderacio-punt" key={punt.id}>
          <h4>{punt.nom}</h4>
          <p>{punt.municipi}</p>
          <details>
            <summary>Mostra els detalls de {punt.nom}</summary>
            <p>{punt.descripcio}</p>
            <p>
              Coordenades: {punt.lat}, {punt.lon}
            </p>
            <p>Proposat per: {punt.creador?.nom || 'Usuari no disponible'}</p>
            <p>
              Data:{' '}
              <time dateTime={punt.dataCreacio}>
                {new Date(punt.dataCreacio).toLocaleString('ca-ES', { timeZone: 'Europe/Madrid' })}
              </time>
            </p>
          </details>
          <div className="punt-row-actions">
            {(['PUBLICAT', 'REBUTJAT'] as const).map((estat) => (
              <button
                key={estat}
                type="button"
                className={estat === 'REBUTJAT' ? 'button-danger' : 'button-secondary'}
                aria-label={`${estat === 'PUBLICAT' ? 'Aprova' : 'Rebutja'} ${punt.nom}`}
                disabled={pending}
                onClick={(event) => {
                  triggerRef.current = event.currentTarget;
                  setNotice('');
                  setActionError('');
                  setTarget({ punt, estat });
                }}
              >
                {estat === 'PUBLICAT' ? 'Aprova' : 'Rebutja'}
              </button>
            ))}
          </div>
        </article>
      ))}
      {target && active ? (
        <div className="punts-dialog-backdrop">
          <div
            ref={dialogRef}
            className="punts-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="moderacio-dialog-title"
            aria-describedby="moderacio-dialog-description"
          >
            <h3 id="moderacio-dialog-title">
              {target.estat === 'PUBLICAT' ? 'Aprovar punt' : 'Rebutjar punt'}
            </h3>
            <p id="moderacio-dialog-description">
              Vols {target.estat === 'PUBLICAT' ? 'aprovar i publicar' : 'rebutjar'}{' '}
              <strong>{target.punt.nom}</strong>?
            </p>
            {actionError ? (
              <p className="admin-message" role="alert">
                {actionError}
              </p>
            ) : null}
            <div className="punt-form-actions">
              <button
                ref={cancelRef}
                type="button"
                disabled={pending}
                onClick={() => {
                  setTarget(null);
                  setActionError('');
                  triggerRef.current?.focus();
                }}
              >
                Cancel·la
              </button>
              {actionError ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setTarget(null);
                    setActionError('');
                    setAttempt((value) => value + 1);
                  }}
                >
                  Actualitza la cua
                </button>
              ) : (
                <button type="button" disabled={pending} onClick={() => void confirm()}>
                  {pending ? 'Desant…' : 'Confirma'}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
