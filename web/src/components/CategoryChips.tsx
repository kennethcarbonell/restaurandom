import { useState } from 'react';
import { api, type Category, type CategoryKind } from '../api.ts';
import { useData } from '../data.tsx';
import { EmojiButton } from './EmojiPicker.tsx';

/** Category groups ("primary categories"), in display order. */
export const GROUPS: { kind: CategoryKind; label: string; example: string }[] = [
  { kind: 'cuisine', label: 'Cuisine', example: 'e.g. Peruvian, Ethiopian' },
  { kind: 'style', label: 'Type', example: 'e.g. Ramen, Dim sum' },
  { kind: 'custom', label: 'Other', example: 'e.g. Date night, Cheap eats' },
];

export const groupLabel = (kind: CategoryKind) => GROUPS.find((g) => g.kind === kind)?.label ?? 'Other';

export function CategoryLabel({ c }: { c: Category }) {
  return (
    <>
      {c.emoji && <span aria-hidden>{c.emoji} </span>}
      {c.name}
    </>
  );
}

/**
 * Multi-select categories, grouped by Cuisine / Type / Other.
 *
 * - compact: every group's chips in one flowing list (used for filters).
 * - otherwise: chosen categories on top, and each group is a dropdown that
 *   opens to its chips; with `allowCreate`, each group can add a new one.
 */
export function CategoryChips(props: {
  selected: number[];
  onChange: (ids: number[]) => void;
  categories?: Category[];
  allowCreate?: boolean;
  compact?: boolean;
}) {
  const data = useData();
  const cats = props.categories ?? data.categories;
  const [open, setOpen] = useState<CategoryKind | null>(null);

  const toggle = (id: number) =>
    props.onChange(props.selected.includes(id) ? props.selected.filter((x) => x !== id) : [...props.selected, id]);

  const chip = (c: Category) => (
    <button
      type="button"
      key={c.id}
      className={props.selected.includes(c.id) ? 'chip on' : 'chip'}
      aria-pressed={props.selected.includes(c.id)}
      onClick={() => toggle(c.id)}
    >
      <CategoryLabel c={c} />
    </button>
  );

  if (props.compact) {
    return (
      <div className="chip-groups compact">
        {GROUPS.map((g) => {
          const items = cats.filter((c) => c.kind === g.kind);
          return items.length ? (
            <div key={g.kind} className="chips">
              {items.map(chip)}
            </div>
          ) : null;
        })}
      </div>
    );
  }

  const chosen = props.selected.map((id) => cats.find((c) => c.id === id)).filter((c) => c !== undefined);

  return (
    <div className="category-picker">
      {chosen.length > 0 ? (
        <div className="chips chosen" aria-label="Chosen categories">
          {chosen.map((c) => (
            <button type="button" key={c.id} className="chip on" onClick={() => toggle(c.id)} aria-label={`Remove ${c.name}`}>
              <CategoryLabel c={c} /> <span aria-hidden>✕</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="muted small">None yet. Open a group below to choose.</p>
      )}

      <div className="dropdowns">
        {GROUPS.map((g) => {
          const items = cats.filter((c) => c.kind === g.kind);
          if (!items.length && !props.allowCreate) return null;
          const count = items.filter((c) => props.selected.includes(c.id)).length;
          const isOpen = open === g.kind;
          return (
            <div key={g.kind} className={isOpen ? 'dropdown open' : 'dropdown'}>
              <button
                type="button"
                className="dropdown-head"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : g.kind)}
              >
                <span>{g.label}</span>
                <span className="dropdown-meta">
                  {count > 0 && <span className="count-pill">{count}</span>}
                  <span className="caret" aria-hidden>
                    ▾
                  </span>
                </span>
              </button>
              {isOpen && (
                <div className="dropdown-body">
                  <div className="chips">{items.map(chip)}</div>
                  {props.allowCreate && (
                    <NewCategory
                      kind={g.kind}
                      placeholder={g.example}
                      onCreated={(cat) => {
                        data.setCategories([...data.categories, cat]);
                        props.onChange([...props.selected, cat.id]);
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NewCategory(props: { kind: CategoryKind; placeholder: string; onCreated: (c: Category) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (!name.trim()) return;
    try {
      props.onCreated(await api.createCategory({ name: name.trim(), emoji, kind: props.kind }));
      setName('');
      setEmoji(null);
      setAdding(false);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!adding) {
    return (
      <button type="button" className="chip add" onClick={() => setAdding(true)}>
        + New {groupLabel(props.kind).toLowerCase()} category
      </button>
    );
  }
  return (
    <>
      {/* Not a <form>: this sits inside the spot form. */}
      <div className="inline-add">
        <EmojiButton value={emoji} onChange={setEmoji} hint={name} />
        <input
          autoFocus
          value={name}
          maxLength={40}
          placeholder={props.placeholder}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void create();
            }
            if (e.key === 'Escape') setAdding(false);
          }}
        />
        <button type="button" className="btn small primary" onClick={() => void create()}>
          Add
        </button>
      </div>
      {error && <p className="field-error">{error}</p>}
    </>
  );
}
