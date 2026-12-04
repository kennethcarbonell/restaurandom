import { useState } from 'react';
import { api, type Category } from '../api.ts';
import { useData } from '../data.tsx';
import { useToast } from '../toast.tsx';

export function CategoriesView() {
  const { categories, setCategories, refresh, session } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [error, setError] = useState<string | null>(null);

  const custom = categories.filter((c) => c.kind === 'custom');
  const builtIn = categories.filter((c) => c.builtIn);

  const add = async () => {
    if (!name.trim()) return;
    try {
      const cat = await api.createCategory({ name, emoji: emoji || null });
      setCategories([...categories, cat]);
      setName('');
      setEmoji('');
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="view">
      <header className="view-header">
        <h1>Categories</h1>
      </header>

      <div className="card">
        <h2 className="card-title">Your categories</h2>
        <p className="muted small">Make your own, like “Date night”, “Cheap eats” or “Near work”.</p>
        <form
          className="inline-add"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input
            className="emoji-input"
            value={emoji}
            maxLength={8}
            placeholder="🙂"
            aria-label="Emoji (optional)"
            onChange={(e) => setEmoji(e.target.value)}
          />
          <input value={name} maxLength={40} placeholder="New category" onChange={(e) => setName(e.target.value)} />
          <button className="btn small primary" type="submit">
            Add
          </button>
        </form>
        {error && <p className="field-error">{error}</p>}
        {custom.length > 0 && (
          <ul className="cat-list">
            {custom.map((c) => (
              <CustomCategoryRow
                key={c.id}
                c={c}
                onChange={(updated) => setCategories(categories.map((x) => (x.id === updated.id ? updated : x)))}
                onDelete={async () => {
                  await api.deleteCategory(c.id);
                  toast({ text: `Deleted “${c.name}”` });
                  await refresh();
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">Built in</h2>
        <ul className="cat-list readonly">
          {builtIn.map((c) => (
            <li key={c.id}>
              <span>
                {c.emoji} {c.name}
              </span>
              <span className="muted small">{c.spotCount || ''}</span>
            </li>
          ))}
        </ul>
      </div>

      {session.authRequired && (
        <button
          className="btn ghost wide"
          onClick={() => void api.logout().then(() => location.reload())}
        >
          Sign out
        </button>
      )}
    </section>
  );
}

function CustomCategoryRow(props: { c: Category; onChange: (c: Category) => void; onDelete: () => Promise<void> }) {
  const { c } = props;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const [emoji, setEmoji] = useState(c.emoji ?? '');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (editing) {
    return (
      <li className="editing">
        <form
          className="inline-add"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              props.onChange(await api.updateCategory(c.id, { name, emoji: emoji || null }));
              setEditing(false);
              setError(null);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <input className="emoji-input" value={emoji} maxLength={8} onChange={(e) => setEmoji(e.target.value)} />
          <input value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
          <button className="btn small primary" type="submit">
            Save
          </button>
        </form>
        {error && <p className="field-error">{error}</p>}
        <div className="row-actions">
          <button
            className={confirm ? 'btn small danger' : 'btn small ghost'}
            onClick={() => (confirm ? void props.onDelete() : setConfirm(true))}
          >
            {confirm ? `Delete (used by ${c.spotCount})` : 'Delete'}
          </button>
          <button className="btn small ghost" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
      </li>
    );
  }
  return (
    <li>
      <button className="cat-row-btn" onClick={() => setEditing(true)}>
        <span>
          {c.emoji} {c.name}
        </span>
        <span className="muted small">
          {c.spotCount ? `${c.spotCount} spot${c.spotCount === 1 ? '' : 's'}` : ''} ✎
        </span>
      </button>
    </li>
  );
}
