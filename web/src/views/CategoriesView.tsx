import { useState } from 'react';
import { api, type Category, type CategoryKind } from '../api.ts';
import { GROUPS, groupLabel } from '../components/CategoryChips.tsx';
import { ThemeSwitch } from '../components/ThemeSwitch.tsx';
import { EmojiButton } from '../components/EmojiPicker.tsx';
import { useData } from '../data.tsx';
import { useToast } from '../toast.tsx';

export function CategoriesView() {
  const { categories, setCategories, refresh, session } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string | null>(null);
  const [kind, setKind] = useState<CategoryKind>('custom');
  const [error, setError] = useState<string | null>(null);

  const replace = (updated: Category) => setCategories(categories.map((x) => (x.id === updated.id ? updated : x)));

  const custom = categories.filter((c) => !c.builtIn);
  const builtIn = categories.filter((c) => c.builtIn);

  const add = async () => {
    if (!name.trim()) return;
    try {
      const cat = await api.createCategory({ name, emoji, kind });
      setCategories([...categories, cat]);
      setName('');
      setEmoji(null);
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
        <p className="muted small">Make your own and put it in a group: a cuisine, a type of food, or anything else.</p>
        <GroupSelect value={kind} onChange={setKind} />
        <form
          className="inline-add"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <EmojiButton value={emoji} onChange={setEmoji} hint={name} />
          <input
            value={name}
            maxLength={40}
            placeholder={GROUPS.find((g) => g.kind === kind)?.example ?? 'New category'}
            onChange={(e) => setName(e.target.value)}
          />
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
                onChange={replace}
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
        <p className="muted small">Tap an emoji to swap it for one you like better.</p>
        {GROUPS.filter((g) => builtIn.some((c) => c.kind === g.kind)).map((g) => (
          <div key={g.kind}>
            <h3 className="chip-group-label">{g.label}</h3>
        <ul className="cat-list readonly">
              {builtIn.filter((c) => c.kind === g.kind).map((c) => (
                <li key={c.id}>
                  <span className="cat-name">
                    <EmojiButton
                      value={c.emoji}
                      defaultEmoji={c.defaultEmoji}
                      hint={c.name}
                      label={`Change emoji for ${c.name}`}
                      onChange={async (e) => {
                        try {
                          replace(await api.updateCategory(c.id, { emoji: e }));
                        } catch (err) {
                          toast({ text: (err as Error).message });
                        }
                      }}
                    />
                    {c.name}
                  </span>
                  <span className="muted small">{c.spotCount || ''}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="card">
        <h2 className="card-title">Appearance</h2>
        <ThemeSwitch />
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
  const [emoji, setEmoji] = useState<string | null>(c.emoji);
  const [kind, setKind] = useState<CategoryKind>(c.kind);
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
              props.onChange(await api.updateCategory(c.id, { name, emoji, kind }));
              setEditing(false);
              setError(null);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <EmojiButton value={emoji} onChange={setEmoji} hint={name} />
          <input value={name} maxLength={40} autoFocus onChange={(e) => setName(e.target.value)} />
          <button className="btn small primary" type="submit">
            Save
          </button>
        </form>
        <GroupSelect value={kind} onChange={setKind} />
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
          {groupLabel(c.kind)}
          {c.spotCount ? ` · ${c.spotCount} spot${c.spotCount === 1 ? '' : 's'}` : ''} ✎
        </span>
      </button>
    </li>
  );
}

function GroupSelect({ value, onChange }: { value: CategoryKind; onChange: (k: CategoryKind) => void }) {
  return (
    <div className="segmented group-select" role="group" aria-label="Group">
      {GROUPS.map((g) => (
        <button
          type="button"
          key={g.kind}
          className={value === g.kind ? 'seg on' : 'seg'}
          aria-pressed={value === g.kind}
          onClick={() => onChange(g.kind)}
        >
          {g.label}
        </button>
      ))}
    </div>
  );
}
