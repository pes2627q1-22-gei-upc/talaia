import { useState, type ReactNode } from 'react';

import { CalendariList } from './CalendariList';
import { CalendariForm } from './CalendariForm';
import { PuntForm } from './PuntForm';
import { PuntsList } from './PuntsList';
import { UsersList } from './UsersList';
import { ModeracioPunts } from './ModeracioPunts';
import { ModeracioFotos } from './ModeracioFotos';

type Screen = { kind: 'list' } | { kind: 'create' } | { kind: 'edit'; puntId: string };

type Props = {
  accessToken: string;
  currentUserId: string;
  onAccessDenied: () => void;
  /** La marca, a dalt de la columna lateral. */
  brand?: ReactNode;
  /** La sessió i el botó per tancar-la, a baix de la columna lateral. */
  account?: ReactNode;
  /** Un avís de l'accés (per exemple, si no s'ha pogut revalidar), a dalt del contingut. */
  notice?: ReactNode;
};

export function AdminWorkspace({
  accessToken,
  currentUserId,
  onAccessDenied,
  brand,
  account,
  notice: accessNotice,
}: Props) {
  const [section, setSection] = useState<'points' | 'users' | 'calendar' | 'moderation'>('points');
  const [usersVisited, setUsersVisited] = useState(false);
  const [calendarVisited, setCalendarVisited] = useState(false);
  const [moderationVisited, setModerationVisited] = useState(false);
  const [moderationSection, setModerationSection] = useState<'points' | 'photos'>('points');
  const [calendarScreen, setCalendarScreen] = useState<
    { kind: 'list' } | { kind: 'create' } | { kind: 'edit'; codi: string }
  >({ kind: 'list' });
  const [calendarNotice, setCalendarNotice] = useState('');
  const [screen, setScreen] = useState<Screen>({ kind: 'list' });
  const [notice, setNotice] = useState('');

  function openCreate() {
    setNotice('');
    setScreen({ kind: 'create' });
  }

  function openEdit(puntId: string) {
    setNotice('');
    setScreen({ kind: 'edit', puntId });
  }

  function returnToList() {
    setScreen({ kind: 'list' });
  }

  function saved(action: 'created' | 'updated') {
    setNotice(action === 'created' ? 'Punt creat correctament.' : 'Canvis desats correctament.');
    setScreen({ kind: 'list' });
  }

  return (
    <section className="admin-workspace" aria-label="Administració">
      <div className="admin-sidebar">
        {brand}
        <nav className="admin-sections" aria-label="Seccions d’administració">
          <button
            type="button"
            aria-current={section === 'points' ? 'page' : undefined}
            onClick={() => setSection('points')}
          >
            Punts
          </button>
          <button
            type="button"
            aria-current={section === 'users' ? 'page' : undefined}
            onClick={() => {
              setUsersVisited(true);
              setSection('users');
            }}
          >
            Usuaris
          </button>
          <button
            type="button"
            aria-current={section === 'calendar' ? 'page' : undefined}
            onClick={() => {
              setCalendarVisited(true);
              setSection('calendar');
            }}
          >
            Calendari
          </button>
          <button
            type="button"
            aria-expanded={section === 'moderation'}
            className={section === 'moderation' ? 'admin-section-parent' : undefined}
            onClick={() => {
              setModerationVisited(true);
              setSection('moderation');
            }}
          >
            Moderació
          </button>
          {section === 'moderation' ? (
            <div className="admin-subsections" aria-label="Cues de moderació">
              <button
                type="button"
                aria-current={moderationSection === 'points' ? 'page' : undefined}
                onClick={() => setModerationSection('points')}
              >
                Punts proposats
              </button>
              <button
                type="button"
                aria-current={moderationSection === 'photos' ? 'page' : undefined}
                onClick={() => setModerationSection('photos')}
              >
                Fotografies
              </button>
            </div>
          ) : null}
        </nav>
        {account}
      </div>
      <div className="admin-main">
        {accessNotice}
        <div id="admin-punts" className="admin-workspace-content" hidden={section !== 'points'}>
          {notice ? (
            <p className="admin-message" role="status">
              {notice}
            </p>
          ) : null}
          {screen.kind === 'list' ? (
            <PuntsList
              accessToken={accessToken}
              onAccessDenied={onAccessDenied}
              onCreate={openCreate}
              onEdit={openEdit}
            />
          ) : (
            <PuntForm
              key={screen.kind === 'edit' ? screen.puntId : 'create'}
              accessToken={accessToken}
              puntId={screen.kind === 'edit' ? screen.puntId : undefined}
              onCancel={returnToList}
              onSaved={saved}
              onAccessDenied={onAccessDenied}
            />
          )}
        </div>
        <div id="admin-usuaris" className="admin-workspace-content" hidden={section !== 'users'}>
          {usersVisited ? (
            <UsersList
              accessToken={accessToken}
              currentUserId={currentUserId}
              active={section === 'users'}
              onAccessDenied={onAccessDenied}
            />
          ) : null}
        </div>
        <div
          id="admin-calendari"
          className="admin-workspace-content"
          hidden={section !== 'calendar'}
        >
          {calendarVisited && calendarScreen.kind === 'list' ? (
            <>
              {calendarNotice && (
                <p className="admin-message" role="status">
                  {calendarNotice}
                </p>
              )}
              <CalendariList
                accessToken={accessToken}
                active={section === 'calendar'}
                onAccessDenied={onAccessDenied}
                onCreate={() => {
                  setCalendarNotice('');
                  setCalendarScreen({ kind: 'create' });
                }}
                onEdit={(codi) => {
                  setCalendarNotice('');
                  setCalendarScreen({ kind: 'edit', codi });
                }}
              />
            </>
          ) : null}
          {calendarVisited && calendarScreen.kind !== 'list' && (
            <CalendariForm
              key={calendarScreen.kind === 'edit' ? calendarScreen.codi : 'create'}
              accessToken={accessToken}
              codi={calendarScreen.kind === 'edit' ? calendarScreen.codi : undefined}
              onAccessDenied={onAccessDenied}
              onCancel={() => setCalendarScreen({ kind: 'list' })}
              onSaved={(action) => {
                setCalendarNotice(
                  action === 'created'
                    ? 'Esdeveniment creat correctament.'
                    : 'Canvis desats correctament.',
                );
                setCalendarScreen({ kind: 'list' });
              }}
            />
          )}
        </div>
        <div
          id="admin-moderacio"
          className="admin-workspace-content"
          hidden={section !== 'moderation'}
        >
          {moderationVisited ? (
            <section aria-labelledby="moderacio-heading">
              <h2 id="moderacio-heading">Moderació</h2>
              <div hidden={moderationSection !== 'points'}>
                <ModeracioPunts
                  accessToken={accessToken}
                  active={section === 'moderation' && moderationSection === 'points'}
                  onAccessDenied={onAccessDenied}
                />
              </div>
              {moderationSection === 'photos' ? (
                <ModeracioFotos
                  accessToken={accessToken}
                  active={section === 'moderation'}
                  onAccessDenied={onAccessDenied}
                />
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </section>
  );
}
