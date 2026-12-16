import { useEffect, useState, type FormEvent } from 'react';
import { api, type Invite, type NewAccount, type Person, type User } from '../api.ts';
import { SearchArea } from '../components/SearchArea.tsx';
import { useData } from '../data.tsx';
import { href } from '../router.ts';
import { ACCENT_PRESETS, accentColors, DEFAULT_ACCENT, setAccent, useAccent } from '../accent.ts';
import { setTheme, useTheme, type Theme } from '../theme.ts';
import { useToast } from '../toast.tsx';

/**
 * Settings tab: your account, appearance, search area and (for the admin)
 * every account on this Restaurandom plus invite links.
 */
export function SettingsView({ onSessionChange }: { onSessionChange: () => void }) {
  const { session } = useData();
  const user = session.user;

  return (
    <section className="view settings-view">
      <header className="view-header">
        <h1>Settings</h1>
      </header>

      <h2 className="settings-label">Your account</h2>
      {!session.accounts ? (
        <SetupAccount onDone={onSessionChange} />
      ) : (
        user && (
          <>
            <div className="card">
              <div className="account-who">
                <span className="avatar" aria-hidden>
                  {user.displayName.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <strong>{user.displayName}</strong>
                  <div className="muted small">
                    @{user.username}
                    {user.isAdmin ? ' · admin' : ''}
                  </div>
                </div>
              </div>
              <button
                className="btn"
                onClick={() =>
                  void api.logout().then(() => {
                    location.hash = href.pick;
                    onSessionChange();
                  })
                }
              >
                Sign out
              </button>
            </div>
            <ChangePassword />
          </>
        )
      )}

      <h2 className="settings-label">Appearance</h2>
      <Appearance />
      <AccentPicker />

      <h2 className="settings-label">Search area</h2>
      <p className="muted small settings-hint">Where Add › Search looks for places.</p>
      <SearchArea onChange={() => {}} />

      {user?.isAdmin && session.accounts && (
        <>
          <h2 className="settings-label">Accounts</h2>
          <People me={user} />
        </>
      )}

      <p className="muted small center settings-version">
        Version from{' '}
        {new Date(__BUILD_TIME__).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
      </p>
    </section>
  );
}

const APPEARANCE: { value: Theme; label: string }[] = [
  { value: 'system', label: '🌗 Match device' },
  { value: 'light', label: '☀️ Light' },
  { value: 'dark', label: '🌙 Dark' },
];

function Appearance() {
  const theme = useTheme();
  return (
    <div className="segmented" role="group" aria-label="Appearance">
      {APPEARANCE.map((o) => (
        <button
          type="button"
          key={o.value}
          className={theme === o.value ? 'seg on' : 'seg'}
          aria-pressed={theme === o.value}
          onClick={() => {
            setTheme(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function AccentPicker() {
  const accent = useAccent();
  const custom = accent.id === 'custom';
  const customHex = custom && accent.hex ? accent.hex : '#e4572e';
  const current = custom ? 'Custom' : (ACCENT_PRESETS.find((p) => p.id === accent.id)?.name ?? '');
  return (
    <div className="card accent-card">
      <div className="accent-head">
        <strong>Accent color</strong>
        <span className="muted small">{current}</span>
      </div>
      <div className="accent-swatches" role="radiogroup" aria-label="Accent color">
        {ACCENT_PRESETS.map((p) => (
          <button
            type="button"
            key={p.id}
            role="radio"
            aria-checked={accent.id === p.id}
            aria-label={p.name}
            title={p.name}
            className={accent.id === p.id ? 'swatch on' : 'swatch'}
            style={{ ['--swatch-l' as string]: p.light, ['--swatch-d' as string]: p.dark }}
            onClick={() => setAccent({ id: p.id })}
          />
        ))}
        <label
          className={custom ? 'swatch custom on' : 'swatch custom'}
          title="Pick your own"
          style={custom ? { ['--swatch-l' as string]: accentColors(accent).light, ['--swatch-d' as string]: accentColors(accent).dark } : undefined}
        >
          <input
            type="color"
            aria-label="Pick your own color"
            value={customHex}
            onChange={(e) => setAccent({ id: 'custom', hex: e.target.value })}
          />
          {!custom && <span aria-hidden>+</span>}
        </label>
      </div>
      {accent.id !== DEFAULT_ACCENT && (
        <button type="button" className="btn ghost small" onClick={() => setAccent({ id: DEFAULT_ACCENT })}>
          Back to the original orange
        </button>
      )}
    </div>
  );
}

function NewAccountFields(props: {
  value: NewAccount & { confirm: string };
  onChange: (v: NewAccount & { confirm: string }) => void;
}) {
  const set = (k: keyof (NewAccount & { confirm: string }), v: string) => props.onChange({ ...props.value, [k]: v });
  return (
    <>
      <label className="field">
        <span>Your name</span>
        <input value={props.value.displayName} maxLength={40} autoComplete="name" onChange={(e) => set('displayName', e.target.value)} />
      </label>
      <label className="field">
        <span>Username</span>
        <input
          value={props.value.username}
          maxLength={32}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          placeholder="e.g. ken"
          onChange={(e) => set('username', e.target.value.toLowerCase())}
        />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          type="password"
          value={props.value.password}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          onChange={(e) => set('password', e.target.value)}
        />
      </label>
      <label className="field">
        <span>Password again</span>
        <input type="password" value={props.value.confirm} autoComplete="new-password" onChange={(e) => set('confirm', e.target.value)} />
      </label>
    </>
  );
}

const emptyAccount = { username: '', displayName: '', password: '', confirm: '' };

function accountProblem(v: NewAccount & { confirm: string }): string | null {
  if (!v.displayName.trim()) return 'Add your name';
  if (!/^[a-z0-9._-]{2,32}$/.test(v.username.trim())) return 'Username: 2 to 32 letters, numbers, dots, dashes or underscores';
  if (v.password.length < 8) return 'Password needs at least 8 characters';
  if (v.password !== v.confirm) return 'The passwords don’t match';
  return null;
}

/** First-time setup: turns the current (only) user into a real account. */
function SetupAccount({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState(emptyAccount);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = accountProblem(form);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await api.setupAccount({ username: form.username.trim(), displayName: form.displayName.trim(), password: form.password });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={submit} noValidate>
      <h2 className="card-title">Set up accounts</h2>
      <p className="muted small">
        Give yourself a username and password. Your spots stay yours. Then you can invite people, and each of them gets
        their own list. After this, everyone signs in with their own account, and the shared app password stops working.
      </p>
      <NewAccountFields value={form} onChange={setForm} />
      {error && <p className="field-error">{error}</p>}
      <button className="btn primary" disabled={busy}>
        {busy ? 'Setting up…' : 'Create my account'}
      </button>
    </form>
  );
}

function ChangePassword() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open)
    return (
      <button className="btn ghost" onClick={() => setOpen(true)}>
        Change password
      </button>
    );

  return (
    <form
      className="card form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (next.length < 8) return setError('New password needs at least 8 characters');
        try {
          await api.updateAccount({ currentPassword: current, newPassword: next });
          setOpen(false);
          setCurrent('');
          setNext('');
          setError(null);
          toast({ text: 'Password changed. Other devices are signed out.' });
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <h2 className="card-title">Change password</h2>
      <label className="field">
        <span>Current password</span>
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="field">
        <span>New password</span>
        <input
          type="password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
      </label>
      {error && <p className="field-error">{error}</p>}
      <div className="row-actions">
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button className="btn primary">Save</button>
      </div>
    </form>
  );
}

const inviteUrl = (token: string) => `${location.origin}${location.pathname}${href.invite(token)}`;
const joinedDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Admin: who has an account, and invite links for new people. */
function People({ me }: { me: User }) {
  const toast = useToast();
  const [users, setUsers] = useState<Person[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    Promise.all([api.users(), api.invites()])
      .then(([u, i]) => {
        setUsers(u);
        setInvites(i);
      })
      .catch((e) => setError((e as Error).message));
  useEffect(() => {
    void load();
  }, []);

  const share = async (url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Join me on Restaurandom', url });
        return;
      } catch {
        // cancelled: fall back to copying
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ text: 'Invite link copied' });
    } catch {
      toast({ text: 'Copy the link from the box' });
    }
  };

  return (
    <div className="card">
      <p className="muted small">
        {users.length === 1 ? 'Just you so far.' : `${users.length} people use this Restaurandom.`} Each person has their own list.
      </p>
      <ul className="people">
        {users.map((u) => (
          <li key={u.id}>
            <span className="avatar small" aria-hidden>
              {u.displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="people-name">
              <span className="people-line">
                {u.displayName} <span className="muted small">@{u.username}</span>
                {u.id === me.id && <span className="muted small"> · you</span>}
                {u.isAdmin && <span className="badge">admin</span>}
              </span>
              <span className="muted small">
                {u.spotCount} {u.spotCount === 1 ? 'spot' : 'spots'} · joined {joinedDate(u.createdAt)}
              </span>
            </span>
            {u.id !== me.id && !u.isAdmin && (
              <button
                className={confirmRemove === u.id ? 'btn small danger' : 'btn small ghost'}
                onClick={async () => {
                  if (confirmRemove !== u.id) return setConfirmRemove(u.id);
                  try {
                    await api.removeUser(u.id);
                    setConfirmRemove(null);
                    toast({ text: `${u.displayName} removed` });
                    void load();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                {confirmRemove === u.id ? 'Remove with their spots?' : 'Remove'}
              </button>
            )}
          </li>
        ))}
      </ul>

      <p className="muted small">
        Invite someone with a link. Each link works once, for 7 days, and gives them their own list.
      </p>
      <button
        className="btn primary"
        onClick={async () => {
          try {
            const { token } = await api.createInvite();
            setFresh(inviteUrl(token));
            void load();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Create invite link
      </button>
      {fresh && (
        <div className="invite-link">
          <input readOnly value={fresh} onFocus={(e) => e.target.select()} aria-label="Invite link" />
          <button className="btn small" onClick={() => void share(fresh)}>
            {'share' in navigator ? 'Share' : 'Copy'}
          </button>
        </div>
      )}
      {invites.length > 0 && (
        <ul className="people">
          {invites.map((i) => (
            <li key={i.id}>
              <span className="people-name muted small">
                Open invite · made {shortDate(i.createdAt)} · expires {shortDate(i.expiresAt)}
              </span>
              <button
                className="btn small ghost"
                onClick={() =>
                  void api.revokeInvite(i.id).then(() => {
                    if (fresh) setFresh(null);
                    void load();
                  })
                }
              >
                Cancel
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/** Signed-out screen for an invite link: pick a username and password. */
export function InviteView({ token, onJoined }: { token: string; onJoined: () => void }) {
  const [invitedBy, setInvitedBy] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [form, setForm] = useState(emptyAccount);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .checkInvite(token)
      .then((r) => setInvitedBy(r.invitedBy))
      .catch((e) => setInvalid((e as Error).message));
  }, [token]);

  return (
    <main className="login">
      <img src="/icon.svg" alt="" width={72} height={72} />
      <h1>Restaurandom</h1>
      {invalid ? (
        <>
          <p className="center">{invalid}</p>
          <a className="btn" href={href.pick}>
            Go to sign in
          </a>
        </>
      ) : (
        invitedBy && (
          <form
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const problem = accountProblem(form);
              if (problem) return setError(problem);
              setBusy(true);
              try {
                await api.acceptInvite(token, {
                  username: form.username.trim(),
                  displayName: form.displayName.trim(),
                  password: form.password,
                });
                location.hash = href.pick;
                onJoined();
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="center">{invitedBy} invited you. Make your account to start your own list of spots.</p>
            <NewAccountFields value={form} onChange={setForm} />
            {error && <p className="field-error">{error}</p>}
            <button className="btn primary wide" disabled={busy}>
              {busy ? 'Creating…' : 'Create account'}
            </button>
          </form>
        )
      )}
    </main>
  );
}
