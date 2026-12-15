import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, setUnauthorizedHandler, type Session } from './api.ts';
import { TabBar } from './components/TabBar.tsx';
import { DataProvider, useData } from './data.tsx';
import { useRoute } from './router.ts';
import { ToastProvider } from './toast.tsx';
import { AddView } from './views/AddView.tsx';
import { CategoriesView } from './views/CategoriesView.tsx';
import { InviteView, SettingsView } from './views/SettingsView.tsx';
import { LoginView } from './views/LoginView.tsx';
import { PickView } from './views/PickView.tsx';
import { SpotDetail } from './views/SpotDetail.tsx';
import { SpotForm } from './views/SpotForm.tsx';
import { SpotsView } from './views/SpotsView.tsx';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .session()
      .then((s) => {
        setSession(s);
        setError(null);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  useEffect(() => {
    load();
    setUnauthorizedHandler(() => setSession((s) => (s ? { ...s, signedIn: false } : s)));
  }, [load]);

  if (error)
    return (
      <main className="login">
        <p className="field-error">{error}</p>
        <button className="btn" onClick={load}>
          Try again
        </button>
      </main>
    );
  if (!session) return null;
  if (!session.signedIn) return <SignedOut session={session} onSignedIn={load} />;

  return (
    <ToastProvider>
      {/* Keyed by user, so switching accounts starts from a clean slate. */}
      <DataProvider key={session.user?.id ?? 0} session={session}>
        <Shell onSessionChange={load} />
      </DataProvider>
    </ToastProvider>
  );
}

function SignedOut({ session, onSignedIn }: { session: Session; onSignedIn: () => void }) {
  const route = useRoute();
  if (route.name === 'invite') return <InviteView token={route.token} onJoined={onSignedIn} />;
  return <LoginView accounts={session.accounts} onSignedIn={onSignedIn} />;
}

/** The bottom-bar tabs. Their screens stay mounted, so switching tabs only shows or hides them. */
const TABS = ['pick', 'spots', 'add', 'categories', 'settings'] as const;
type TabName = (typeof TABS)[number];

function Shell({ onSessionChange }: { onSessionChange: () => void }) {
  const route = useRoute();
  const { error, refresh } = useData();
  const tab = (TABS as readonly string[]).includes(route.name) ? (route.name as TabName) : null;
  const addMode = route.name === 'add' ? route.mode : 'custom';

  const screens: Record<TabName, ReactNode> = {
    pick: <PickView />,
    spots: <SpotsView />,
    add: <AddView mode={addMode} />,
    categories: <CategoriesView />,
    settings: <SettingsView onSessionChange={onSessionChange} />,
  };

  return (
    <div className="app">
      <main className="content">
        {error && (
          <div className="banner">
            {error}{' '}
            <button className="btn small" onClick={() => void refresh()}>
              Retry
            </button>
          </div>
        )}
        {/*
          Every tab screen is built once and kept. Switching tabs used to
          rebuild the whole screen, and the iPhone Home Screen app showed it
          being drawn in (categories and emoji popping in). Now a switch only
          shows a screen that is already built and laid out.
        */}
        {TABS.map((name) => (
          <div key={name} className={tab === name ? 'pane on' : 'pane'} inert={tab !== name}>
            {screens[name]}
          </div>
        ))}
        {route.name === 'spot' && <SpotDetail id={route.id} />}
        {route.name === 'edit' && <SpotForm key={`edit-${route.id}`} spotId={route.id} />}
        {route.name === 'invite' && <InviteSignedIn />}
      </main>
      <TabBar route={route} />
    </div>
  );
}

/** An invite link opened while already signed in. */
function InviteSignedIn() {
  return (
    <section className="view">
      <div className="empty">
        <p>This is an invite link for someone new. Sign out first if you want to make a second account with it.</p>
        <a className="btn" href="#/settings">
          Go to Settings
        </a>
      </div>
    </section>
  );
}
