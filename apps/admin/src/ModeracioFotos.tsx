import { useEffect, useRef, useState } from 'react';
import type { DecisioModeracioFoto, FotoPendent } from '@talaia/shared';

import { getFotosPendents, moderaFoto, ModeracioApiError } from './moderacioApi';

type Props = { accessToken: string; active: boolean; onAccessDenied: () => void };
type Target = { foto: FotoPendent; estat: DecisioModeracioFoto['estat'] };
type ImageState = 'loading' | 'loaded' | 'error';

export function ModeracioFotos({ accessToken, active, onAccessDenied }: Props) {
  const token = useRef(accessToken);
  token.current = accessToken;
  const [fotos, setFotos] = useState<FotoPendent[] | null>(null);
  const [images, setImages] = useState<Record<string, ImageState>>({});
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
    setFotos(null);
    setImages({});
    setError('');
    void getFotosPendents(token.current, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setFotos(result);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ModeracioApiError && (cause.status === 401 || cause.status === 403)) {
          onAccessDenied();
        } else {
          setError('No s’han pogut carregar les fotografies pendents. Torna-ho a provar.');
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
    if (
      !target ||
      pendingRef.current ||
      (target.estat === 'APROVADA' && images[target.foto.id] !== 'loaded')
    )
      return;
    pendingRef.current = true;
    setPending(true);
    setActionError('');
    setNotice('');
    try {
      await moderaFoto(token.current, target.foto.id, { estat: target.estat });
      setFotos((current) => current?.filter((foto) => foto.id !== target.foto.id) ?? null);
      setNotice(
        target.estat === 'APROVADA' ? 'Fotografia aprovada.' : 'Fotografia rebutjada i eliminada.',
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
        setNotice('La fotografia ja no està disponible per moderar. Es tornarà a carregar la cua.');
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
    <section aria-labelledby="moderacio-fotos-heading">
      <h3 id="moderacio-fotos-heading">Fotografies</h3>
      {notice ? (
        <p className="admin-message" role="status">
          {notice}
        </p>
      ) : null}
      {fotos === null && !error ? (
        <p className="admin-state" role="status">
          Carregant fotografies pendents…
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
      {fotos?.length === 0 ? (
        <p className="admin-state" role="status">
          No hi ha fotografies pendents de moderació.
        </p>
      ) : null}
      {fotos?.map((foto) => {
        const imageState = foto.url ? (images[foto.id] ?? 'loading') : 'error';
        return (
          <article className="moderacio-punt moderacio-foto" key={foto.id}>
            <h4>{foto.puntNom}</h4>
            <p>Enviada per: {foto.creador?.nom || 'Usuari no disponible'}</p>
            <p>
              Data:{' '}
              <time dateTime={foto.dataCreacio}>
                {new Date(foto.dataCreacio).toLocaleString('ca-ES', { timeZone: 'Europe/Madrid' })}
              </time>
            </p>
            {foto.url && imageState !== 'error' ? (
              <img
                src={foto.url}
                alt={`Fotografia pendent de ${foto.puntNom}`}
                onLoad={() => setImages((current) => ({ ...current, [foto.id]: 'loaded' }))}
                onError={() => setImages((current) => ({ ...current, [foto.id]: 'error' }))}
              />
            ) : null}
            {imageState === 'loading' ? <p role="status">Carregant la fotografia…</p> : null}
            {imageState === 'error' ? (
              <div>
                <p className="admin-message" role="alert">
                  No es pot mostrar la fotografia. Cal veure-la abans d’aprovar-la.
                </p>
                <button type="button" onClick={() => setAttempt((value) => value + 1)}>
                  Actualitza la cua
                </button>
              </div>
            ) : null}
            <div className="punt-row-actions">
              {(['APROVADA', 'REBUTJADA'] as const).map((estat) => (
                <button
                  key={estat}
                  type="button"
                  className={estat === 'REBUTJADA' ? 'button-danger' : 'button-secondary'}
                  aria-label={`${estat === 'APROVADA' ? 'Aprova' : 'Rebutja'} la fotografia de ${foto.puntNom}`}
                  disabled={pending || (estat === 'APROVADA' && imageState !== 'loaded')}
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setNotice('');
                    setActionError('');
                    setTarget({ foto, estat });
                  }}
                >
                  {estat === 'APROVADA' ? 'Aprova' : 'Rebutja'}
                </button>
              ))}
            </div>
          </article>
        );
      })}
      {target && active ? (
        <div className="punts-dialog-backdrop">
          <div
            ref={dialogRef}
            className="punts-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="moderacio-foto-dialog-title"
            aria-describedby="moderacio-foto-dialog-description"
          >
            <h3 id="moderacio-foto-dialog-title">
              {target.estat === 'APROVADA' ? 'Aprovar fotografia' : 'Rebutjar fotografia'}
            </h3>
            <p id="moderacio-foto-dialog-description">
              Vols {target.estat === 'APROVADA' ? 'aprovar' : 'rebutjar'} la fotografia de{' '}
              <strong>{target.foto.puntNom}</strong>?{' '}
              {target.estat === 'REBUTJADA'
                ? 'La fotografia s’eliminarà.'
                : 'La fotografia es publicarà a la galeria.'}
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
                <button
                  type="button"
                  disabled={
                    pending || (target.estat === 'APROVADA' && images[target.foto.id] !== 'loaded')
                  }
                  onClick={() => void confirm()}
                >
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
