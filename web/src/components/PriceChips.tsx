/** Price level picker. In `multi` mode it toggles several levels (for filters). */
export function PriceChips(props: { value: number[]; onChange: (v: number[]) => void; multi?: boolean }) {
  return (
    <div className="segmented" role="group" aria-label="Price">
      {[1, 2, 3, 4].map((p) => {
        const on = props.value.includes(p);
        return (
          <button
            type="button"
            key={p}
            className={on ? 'seg on' : 'seg'}
            aria-pressed={on}
            onClick={() => {
              if (props.multi) props.onChange(on ? props.value.filter((x) => x !== p) : [...props.value, p].sort());
              else props.onChange(on ? [] : [p]);
            }}
          >
            {'$'.repeat(p)}
          </button>
        );
      })}
    </div>
  );
}
