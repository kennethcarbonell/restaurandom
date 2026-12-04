import { useState } from 'react';
import { api, type Category } from '../api.ts';
import { useData } from '../data.tsx';
import { EmojiButton } from './EmojiPicker.tsx';

const GROUPS: { kind: Category['kind']; label: string }[] = [
  { kind: 'custom', label: 'Yours' },
  { kind: 'cuisine', label: 'Cuisine' },
  { kind: 'style', label: 'Type' },
];

export function CategoryLabel({ c }: { c: Category }) {
  return (
    <>
      {c.emoji && <span aria-hidden>{c.emoji} </span>}
      {c.name}
    </>
  );
}

/**
 * Multi-select category chips, grouped. With `allowCreate`, offers an inline
 * "New category" field that creates and selects a custom category.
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
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: number) =>
    props.onChange(props.selected.includes(id) ? props.selected.filter((x) => x !== id) : [...props.selected, id]);

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      const cat = await api.createCategory({ name, emoji: newEmoji });
      data.setCategories([...data.categories, cat]);
      props.onChange([...props.selected, cat.id]);
      setNewName('');
      setNewEmoji(null);
      setAdding(false);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className={props.compact ? 'chip-groups compact' : 'chip-groups'}>
      {GROUPS.map((g) => {
        const items = cats.filter((c) => c.kind === g.kind);
        if (!items.length && !(g.kind === 'custom' && props.allowCreate)) return null;
        return (
          <div key={g.kind} className="chip-group">
            {!props.compact && <div className="chip-group-label">{g.label}</div>}
            <div className="chips">
              {items.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  className={props.selected.includes(c.id) ? 'chip on' : 'chip'}
                  aria-pressed={props.selected.includes(c.id)}
                  onClick={() => toggle(c.id)}
                >
                  <CategoryLabel c={c} />
                </button>
              ))}
              {g.kind === 'custom' && props.allowCreate && !adding && (
                <button type="button" className="chip add" onClick={() => setAdding(true)}>
                  + New
                </button>
              )}
            </div>
            {g.kind === 'custom' && adding && (
              <div className="inline-add">
                <EmojiButton value={newEmoji} onChange={setNewEmoji} hint={newName} />
                <input
                  autoFocus
                  value={newName}
                  maxLength={40}
                  placeholder="e.g. Date night, Late night"
                  onChange={(e) => setNewName(e.target.value)}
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
                <button type="button" className="btn small ghost" onClick={() => setAdding(false)}>
                  Cancel
                </button>
              </div>
            )}
            {g.kind === 'custom' && error && <p className="field-error">{error}</p>}
          </div>
        );
      })}
    </div>
  );
}
