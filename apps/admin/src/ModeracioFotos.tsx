import { useEffect, useState } from 'react';
import type { DecisioModeracioFoto } from '@talaia/shared';

import { ConfirmDialog } from './ConfirmDialog';
import { getFotosPendents, moderaFoto } from './moderacioApi';
import { useModerationQueue } from './useModerationQueue';

const config = {
  fetcher: getFotosPendents,
  decide: moderaFoto,
  loadError: 'No s’han pogut carregar les fotografies pendents. Torna-ho a provar.',
  unavailable: 'La fotografia ja no està disponible per moderar. Es tornarà a carregar la cua.',
  success: (_foto: { id: string }, estat: DecisioModeracioFoto['estat']) =>
    estat === 'APROVADA' ? 'Fotografia aprovada.' : 'Fotografia rebutjada i eliminada.',
};

type Props = { accessToken: string; active: boolean; onAccessDenied: () => void };
type ImageState = 'loading' | 'loaded' | 'error';

export function ModeracioFotos({ accessToken, active, onAccessDenied }: Props) {
  const {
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
  } = useModerationQueue(config, accessToken, active, onAccessDenied);
  const [images, setImages] = useState<Record<string, ImageState>>({});
  useEffect(() => {
    if (active) setImages({});
  }, [active, attempt]);

  return (
    <section aria-labelledby="moderacio-fotos-heading">
      <h3 id="moderacio-fotos-heading">Fotografies</h3>
      {notice ? (
        <p className="admin-message" role="status">
          {notice}
        </p>
      ) : null}
      {items === null && !error ? (
        <p className="admin-state" role="status">
          Carregant fotografies pendents…
        </p>
      ) : null}
      {error ? (
        <div>
          <p className="admin-message" role="alert">
            {error}
          </p>
          <button type="button" onClick={() => reload()}>
            Torna-ho a provar
          </button>
        </div>
      ) : null}
      {items?.length === 0 ? (
        <p className="admin-state" role="status">
          No hi ha fotografies pendents de moderació.
        </p>
      ) : null}
      {items?.map((foto) => {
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
            {imageState === 'loading' ? <p>Carregant la fotografia…</p> : null}
            {imageState === 'error' ? (
              <div>
                <p className="admin-message" role="alert">
                  No es pot mostrar la fotografia. Cal veure-la abans d’aprovar-la.
                </p>
                <button type="button" onClick={() => reload()}>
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
                    open(foto, estat, event.currentTarget);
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
        <ConfirmDialog
          title={target.estat === 'APROVADA' ? 'Aprovar fotografia' : 'Rebutjar fotografia'}
          description={
            <>
              Vols {target.estat === 'APROVADA' ? 'aprovar' : 'rebutjar'} la fotografia de{' '}
              <strong>{target.item.puntNom}</strong>?{' '}
              {target.estat === 'REBUTJADA'
                ? 'La fotografia s’eliminarà.'
                : 'La fotografia es publicarà a la galeria.'}
            </>
          }
          error={actionError}
          pending={pending}
          confirmDisabled={target.estat === 'APROVADA' && images[target.item.id] !== 'loaded'}
          onCancel={cancel}
          onConfirm={() => void confirm()}
          onReload={reload}
        />
      ) : null}
    </section>
  );
}
