import type { DecisioModeracioPunt, PuntPendent } from '@talaia/shared';

import { ConfirmDialog } from './ConfirmDialog';
import { getPuntsPendents, moderaPunt } from './moderacioApi';
import { useModerationQueue } from './useModerationQueue';

const config = {
  fetcher: getPuntsPendents,
  decide: moderaPunt,
  loadError: 'No s’han pogut carregar els punts pendents. Torna-ho a provar.',
  unavailable: 'El punt ja no està disponible per moderar. Es tornarà a carregar la cua.',
  success: (punt: PuntPendent, estat: DecisioModeracioPunt['estat']) =>
    estat === 'PUBLICAT' ? `${punt.nom} s’ha aprovat i publicat.` : `${punt.nom} s’ha rebutjat.`,
};

type Props = { accessToken: string; active: boolean; onAccessDenied: () => void };

export function ModeracioPunts({ accessToken, active, onAccessDenied }: Props) {
  const { items, error, notice, actionError, target, pending, reload, open, cancel, confirm } =
    useModerationQueue(config, accessToken, active, onAccessDenied);

  return (
    <section aria-labelledby="moderacio-punts-heading">
      <h3 id="moderacio-punts-heading">Punts proposats</h3>
      {notice ? (
        <p className="admin-message" role="status">
          {notice}
        </p>
      ) : null}
      {items === null && !error ? (
        <p className="admin-state" role="status">
          Carregant punts pendents…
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
          No hi ha punts pendents de moderació.
        </p>
      ) : null}
      {items?.map((punt) => (
        <article className="moderacio-punt" key={punt.id}>
          <h4>{punt.nom}</h4>
          <p>{punt.municipi}</p>
          <details>
            <summary>Mostra els detalls de {punt.nom}</summary>
            <p>{punt.descripcio}</p>
            <p>
              Coordenades: {punt.lat}, {punt.lon}
            </p>
            <p>
              <a
                href={`https://www.openstreetmap.org/?mlat=${punt.lat}&mlon=${punt.lon}#map=16/${punt.lat}/${punt.lon}`}
                target="_blank"
                rel="noreferrer"
              >
                Obre al mapa
              </a>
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
                  open(punt, estat, event.currentTarget);
                }}
              >
                {estat === 'PUBLICAT' ? 'Aprova' : 'Rebutja'}
              </button>
            ))}
          </div>
        </article>
      ))}
      {target && active ? (
        <ConfirmDialog
          title={target.estat === 'PUBLICAT' ? 'Aprovar punt' : 'Rebutjar punt'}
          description={
            <>
              Vols {target.estat === 'PUBLICAT' ? 'aprovar i publicar' : 'rebutjar'}{' '}
              <strong>{target.item.nom}</strong>?
            </>
          }
          error={actionError}
          pending={pending}
          onCancel={cancel}
          onConfirm={() => void confirm()}
          onReload={reload}
        />
      ) : null}
    </section>
  );
}
