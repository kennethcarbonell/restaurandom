import { useState } from 'react';
import { api, type Category, type CategoryKind } from '../api.ts';
import { useData } from '../data.tsx';
import { EmojiButton } from './EmojiPicker.tsx';

/** Category groups ("primary categories"), in display order. */
export const GROUPS: { kind: CategoryKind; label: string; example: string }[] = [
  { kind: 'cuisine', label: 'Cuisine', example: 'e.g. Peruvian, Ethiopian' },
  { kind: 'style', label: 'Type', example: 'e.g. Ramen, Dim sum' },
  { kind: 'service', label: 'Dining', example: 'e.g. Patio, Late night' },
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
 * Multi-select categories, grouped by Cuisine / Type / Dining / Other.
 *
 * - compact: every group's chips in one flowing list (used for filters).
 * - otherwise: chosen categories on top, then a tab per group that stays
 *   in view while you pick; with `allowCreate`, each group can add a new one.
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
  const [tab, setTab] = useState<CategoryKind>('cuisine');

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
  const groups = GROUPS.filter((g) => props.allowCreate || cats.some((c) => c.kind === g.kind));
  const active = groups.find((g) => g.kind === tab) ?? groups[0];
  const items = active ? cats.filter((c) => c.kind === active.kind) : [];

  return (
    <div className="category-picker">
      {chosen.length > 0 && (
        <div className="chips chosen" aria-label="Chosen categories">
          {chosen.map((c) => (
            <button type="button" key={c.id} className="chip on" onClick={() => toggle(c.id)} aria-label={`Remove ${c.name}`}>
              <CategoryLabel c={c} /> <span aria-hidden>✕</span>
            </button>
          ))}
        </div>
      )}

      <div className="group-tabs">
        {/* Group tabs always stay in view; picking a category never hides them. */}
        <div className="segmented" role="tablist" aria-label="Category groups">
          {groups.map((g) => {
            const count = cats.filter((c) => c.kind === g.kind && props.selected.includes(c.id)).length;
            return (
              <button
                type="button"
                role="tab"
                key={g.kind}
                aria-selected={active?.kind === g.kind}
                className={active?.kind === g.kind ? 'seg on' : 'seg'}
                onClick={() => setTab(g.kind)}
              >
                {g.label}
                {count > 0 && <span className="count-pill">{count}</span>}
              </button>
            );
          })}
        </div>
        {active && (
          <div className="group-panel" role="tabpanel" aria-label={active.label}>
            {items.length > 0 ? <div className="chips">{items.map(chip)}</div> : <p className="muted small">None yet.</p>}
            {props.allowCreate && (
              <NewCategory
                key={active.kind}
                kind={active.kind}
                placeholder={active.example}
                onCreated={(cat) => {
                  data.setCategories([...data.categories, cat]);
                  props.onChange([...props.selected, cat.id]);
                }}
              />
            )}
          </div>
        )}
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
