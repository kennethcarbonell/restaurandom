import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EMOJI_GROUPS, firstEmoji, loadAllEmoji, matchEmoji, type EmojiGroup } from '../emojiData.ts';

/**
 * Button showing the current emoji; tapping it opens a sheet to pick a new one.
 * `hint` (usually the category name) drives the "Suggested" row.
 */
export function EmojiButton(props: {
  value: string | null;
  onChange: (emoji: string | null) => void;
  hint?: string;
  /** Built-ins: the default to offer "Reset" back to. */
  defaultEmoji?: string | null;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={props.value ? 'emoji-btn' : 'emoji-btn empty'}
        aria-label={props.label ?? (props.value ? `Emoji ${props.value}, tap to change` : 'Choose an emoji')}
        onClick={() => setOpen(true)}
      >
        {props.value ?? '🙂'}
        <span className="emoji-btn-caret" aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <EmojiSheet
          value={props.value}
          hint={props.hint}
          defaultEmoji={props.defaultEmoji}
          onClose={() => setOpen(false)}
          onPick={(e) => {
            props.onChange(e);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

function EmojiSheet(props: {
  value: string | null;
  hint?: string;
  defaultEmoji?: string | null;
  onPick: (emoji: string | null) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState('');
  const [all, setAll] = useState<EmojiGroup[]>([]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const onClose = useRef(props.onClose);
  onClose.current = props.onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose.current();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadAllEmoji()
      .then((groups) => !cancelled && setAll(groups))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const suggested = useMemo(() => matchEmoji(props.hint ?? '', 8), [props.hint]);
  const results = useMemo(() => (q.trim() ? matchEmoji(q, 80, all) : null), [q, all]);
  const typed = firstEmoji(custom);

  const cell = (emoji: string) => (
    <button
      type="button"
      key={emoji}
      className={emoji === props.value ? 'emoji-cell on' : 'emoji-cell'}
      onClick={() => props.onPick(emoji)}
      aria-label={emoji}
      aria-pressed={emoji === props.value}
    >
      {emoji}
    </button>
  );

  return createPortal(
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Choose an emoji"
        tabIndex={-1}
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <input
            type="search"
            placeholder="Search: taco, thai, heart, dog…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search emoji"
          />
          <button type="button" className="btn small ghost" onClick={props.onClose}>
            Done
          </button>
        </div>

        <div className="sheet-body">
          {results ? (
            results.length ? (
              <div className="emoji-grid">{results.map(cell)}</div>
            ) : (
              <p className="muted small">No matches. Type or paste any emoji below.</p>
            )
          ) : (
            <>
              {suggested.length > 0 && (
                <section>
                  <h3 className="emoji-group-label">Suggested</h3>
                  <div className="emoji-grid">{suggested.map(cell)}</div>
                </section>
              )}
              {EMOJI_GROUPS.map((g) => (
                <section key={g.label}>
                  <h3 className="emoji-group-label">{g.label}</h3>
                  <div className="emoji-grid">{g.items.map(([e]) => cell(e))}</div>
                </section>
              ))}
              {all.length > 0 && <h3 className="emoji-all-label">All emoji</h3>}
              {all.map((g) => (
                <section key={`all-${g.label}`}>
                  <h3 className="emoji-group-label">{g.label}</h3>
                  <div className="emoji-grid">{g.items.map(([e]) => cell(e))}</div>
                </section>
              ))}
            </>
          )}
        </div>

        <div className="sheet-foot">
          {/* Not a <form>: this sheet can open inside the spot form. */}
          <div className="inline-add">
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (typed) props.onPick(typed);
                }
              }}
              placeholder="Or type any emoji"
              aria-label="Type or paste any emoji"
            />
            <button className="btn small primary" type="button" disabled={!typed} onClick={() => typed && props.onPick(typed)}>
              Use {typed ?? ''}
            </button>
          </div>
          {props.defaultEmoji !== undefined ? (
            props.value !== props.defaultEmoji && (
              <button type="button" className="btn small ghost" onClick={() => props.onPick(null)}>
                Reset to {props.defaultEmoji}
              </button>
            )
          ) : (
            props.value && (
              <button type="button" className="btn small ghost" onClick={() => props.onPick(null)}>
                No emoji
              </button>
            )
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
