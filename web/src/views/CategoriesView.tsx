import { useRef, useState } from 'react';
import { api, type Category, type CategoryKind } from '../api.ts';
import { GROUPS, groupLabel } from '../components/CategoryChips.tsx';
import { EmojiButton } from '../components/EmojiPicker.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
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

  const add = async () => {
    if (!name.trim()) return;
    try {
      const cat = await api.createCategory({ name, emoji, kind });
      setCategories([...categories, cat]);
      setName('');
      setEmoji(null);
      setError(null);
      toast({ text: `Added “${cat.name}” to ${groupLabel(cat.kind)}` });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const move = async (c: Category, to: CategoryKind) => {
    if (c.kind === to) return;
    const before = categories;
    setCategories(categories.map((x) => (x.id === c.id ? { ...x, kind: to } : x)));
    try {
      const updated = await api.updateCategory(c.id, { kind: to });
      setCategories(before.map((x) => (x.id === updated.id ? updated : x)));
      toast({ text: `Moved “${c.name}” to ${groupLabel(to)}` });
    } catch (e) {
      setCategories(before);
      toast({ text: (e as Error).message });
    }
  };

  const drag = useGroupDrag((id, to) => {
    const c = categories.find((x) => x.id === id);
    if (c) void move(c, to);
  });
  const dragged = drag.state && categories.find((c) => c.id === drag.state!.id);

  return (
    <section className="view">
      <header className="view-header">
        <h1>Categories</h1>
        <ThemeToggle />
      </header>

      <div className="card">
        <h2 className="card-title">New category</h2>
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
      </div>

      <p className="muted small drag-hint">
        Drag <span className="handle-sample">⠿</span> to move a category to another group. Tap an emoji to change it.
      </p>

      {GROUPS.map((g) => {
        const items = categories
          .filter((c) => c.kind === g.kind)
          .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
        const isTarget = drag.state?.over === g.kind && dragged?.kind !== g.kind;
        return (
          <div key={g.kind} className={isTarget ? 'card group-zone over' : 'card group-zone'} data-group={g.kind}>
            <h2 className="card-title group-title">
              {g.label} <span className="count">{items.length}</span>
            </h2>
            {items.length === 0 ? (
              <p className="muted small drop-empty">Drop a category here</p>
            ) : (
              <ul className="cat-list">
                {items.map((c) => (
                  <CategoryRow
                    key={c.id}
                    c={c}
                    dragging={drag.state?.id === c.id}
                    onHandleDown={(e) => drag.start(e, c)}
                    onMove={(to) => void move(c, to)}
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
        );
      })}

      {drag.state && dragged && (
        <div className="drag-ghost" style={{ left: drag.state.x, top: drag.state.y }} aria-hidden>
          {dragged.emoji} {dragged.name}
        </div>
      )}

      {session.authRequired && (
        <button className="btn ghost wide" onClick={() => void api.logout().then(() => location.reload())}>
          Sign out
        </button>
      )}
    </section>
  );
}

/**
 * Drag with a finger or mouse from a handle, drop on any element with
 * data-group. Pointer events (not HTML5 drag-and-drop) so it works on phones.
 */
function useGroupDrag(onDrop: (id: number, to: CategoryKind) => void) {
  const [state, setState] = useState<{ id: number; x: number; y: number; over: CategoryKind | null } | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;

  const start = (e: React.PointerEvent<HTMLElement>, c: Category) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    let over: CategoryKind | null = c.kind;
    let scroll = 0;
    let timer = 0;
    const groupAt = (x: number, y: number) =>
      ((document.elementFromPoint(x, y)?.closest('[data-group]') as HTMLElement | null)?.dataset.group as
        | CategoryKind
        | undefined) ?? null;
    setState({ id: c.id, x: e.clientX, y: e.clientY, over });
    navigator.vibrate?.(10);

    // Scroll the page while holding near the top or bottom edge.
    const tick = () => {
      if (scroll) window.scrollBy(0, scroll);
      timer = requestAnimationFrame(tick);
    };
    timer = requestAnimationFrame(tick);

    const move = (ev: PointerEvent) => {
      over = groupAt(ev.clientX, ev.clientY);
      const edge = 70;
      const bottom = window.innerHeight - 80; // above the tab bar
      scroll = ev.clientY < edge ? -8 : ev.clientY > bottom ? 8 : 0;
      setState({ id: c.id, x: ev.clientX, y: ev.clientY, over });
    };
    const end = (ev: PointerEvent) => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      cancelAnimationFrame(timer);
      setState(null);
      if (ev.type === 'pointerup' && over && over !== c.kind) dropRef.current(c.id, over);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  };

  return { state, start };
}

function CategoryRow(props: {
  c: Category;
  dragging: boolean;
  onHandleDown: (e: React.PointerEvent<HTMLElement>) => void;
  onMove: (to: CategoryKind) => void;
  onChange: (c: Category) => void;
  onDelete: () => Promise<void>;
}) {
  const { c } = props;
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(c.name);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setEmoji = async (emoji: string | null) => {
    try {
      props.onChange(await api.updateCategory(c.id, { emoji }));
    } catch (err) {
      toast({ text: (err as Error).message });
    }
  };

  const handle = (
    <button
      type="button"
      className="drag-handle"
      aria-label={`Move ${c.name}. Drag to another group, or use the arrow keys.`}
      onPointerDown={props.onHandleDown}
      onKeyDown={(e) => {
        const i = GROUPS.findIndex((g) => g.kind === c.kind);
        const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        const to = GROUPS[i + step];
        if (step && to) {
          e.preventDefault();
          props.onMove(to.kind);
        }
      }}
    >
      ⠿
    </button>
  );

  if (editing) {
    return (
      <li className="editing">
        <form
          className="inline-add"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              props.onChange(await api.updateCategory(c.id, { name }));
              setEditing(false);
              setError(null);
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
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
    <li className={props.dragging ? 'cat-row dragging' : 'cat-row'}>
      {handle}
      <EmojiButton
        value={c.emoji}
        defaultEmoji={c.builtIn ? c.defaultEmoji : undefined}
        hint={c.name}
        label={`Change emoji for ${c.name}`}
        onChange={(e) => void setEmoji(e)}
      />
      {c.builtIn ? (
        <span className="cat-row-name">{c.name}</span>
      ) : (
        <button className="cat-row-name editable" onClick={() => setEditing(true)} aria-label={`Rename or delete ${c.name}`}>
          {c.name} <span className="muted small">✎</span>
        </button>
      )}
      <span className="muted small cat-row-meta">
        {c.spotCount ? `${c.spotCount} spot${c.spotCount === 1 ? '' : 's'}` : ''}
      </span>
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
