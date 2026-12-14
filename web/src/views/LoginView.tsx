import { useState } from 'react';
import { api } from '../api.ts';

export function LoginView({ onSignedIn, accounts }: { onSignedIn: () => void; accounts: boolean }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <main className="login">
      <img src="/icon.svg" alt="" width={72} height={72} />
      <h1>Restaurandom</h1>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api.login(password, accounts ? username.trim() : undefined);
            onSignedIn();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {accounts && (
          <input
            autoFocus
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        )}
        <input
          type="password"
          autoFocus={!accounts}
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="field-error">{error}</p>}
        <button className="btn primary wide" disabled={busy || !password || (accounts && !username.trim())}>
          {busy ? 'Checking…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
