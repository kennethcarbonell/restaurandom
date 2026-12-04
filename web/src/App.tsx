import { useCallback, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler, type Session } from './api.ts';
import { TabBar } from './components/TabBar.tsx';
import { DataProvider, useData } from './data.tsx';
import { useRoute } from './router.ts';
import { ToastProvider } from './toast.tsx';
import { AddView } from './views/AddView.tsx';
import { CategoriesView } from './views/CategoriesView.tsx';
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
  if (!session.signedIn) return <LoginView onSignedIn={load} />;

  return (
    <ToastProvider>
      <DataProvider session={session}>
        <Shell />
      </DataProvider>
    </ToastProvider>
  );
}

function Shell() {
  const route = useRoute();
  const { error, refresh } = useData();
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
        {route.name === 'pick' && <PickView />}
        {route.name === 'spots' && <SpotsView />}
        {route.name === 'spot' && <SpotDetail id={route.id} />}
        {route.name === 'edit' && <SpotForm key={`edit-${route.id}`} spotId={route.id} />}
        {route.name === 'add' && <AddView mode={route.mode} />}
        {route.name === 'categories' && <CategoriesView />}
      </main>
      <TabBar route={route} />
    </div>
  );
}
