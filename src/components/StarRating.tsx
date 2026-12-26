import { useState } from 'react';
import { Minus, Plus, Star } from 'lucide-react';

interface StarRatingProps {
  value: number;
  onChange: (rating: number) => void;
  clearable?: boolean;
  disabled?: boolean;
  // Movie details save immediately. Wait for a complete number before writing.
  autoSave?: boolean;
}

export function StarRating({ value, onChange, clearable, disabled, autoSave }: StarRatingProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shown = draft !== null && !invalid ? Number(draft) : value;
  const tenths = Math.round(shown * 10);

  function choose(next: number) {
    setDraft(null);
    setInvalid(false);
    if (next !== value) onChange(next);
  }

  return (
    <fieldset className="rating-control" disabled={disabled}>
      <legend className="sr-only">Star rating</legend>
      <div className="rating-row">
        <div>
          <p className="font-semibold">Your rating</p>
          {clearable && shown > 0 && (
            <button type="button" className="text-xs text-accent" onClick={() => choose(0)}>Clear</button>
          )}
        </div>
        <div className="rating-stepper">
          <button type="button" aria-label="Decrease rating by 0.1"
            disabled={tenths <= 10} onClick={() => choose((tenths - 1) / 10)}>
            <Minus size={17} />
          </button>
          <input
            type="number" inputMode="decimal" min="1" max="5" step="0.1"
            required={!clearable} aria-label="Rating out of 5" aria-invalid={invalid}
            placeholder="—" value={draft ?? (value ? value.toFixed(1) : '')}
            onFocus={event => event.currentTarget.select()}
            onChange={event => {
              const input = event.currentTarget;
              setDraft(input.value);
              setInvalid(!input.validity.valid);
              if (!autoSave && input.validity.valid) onChange(input.value ? input.valueAsNumber : 0);
            }}
            onBlur={event => {
              if (draft === null) return;
              const input = event.currentTarget;
              if (input.validity.valid) choose(input.value ? input.valueAsNumber : 0);
            }}
            onKeyDown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (event.currentTarget.reportValidity()) event.currentTarget.blur();
              }
            }}
          />
          <span aria-hidden="true">/ 5</span>
          <button type="button" aria-label="Increase rating by 0.1"
            disabled={tenths >= 50} onClick={() => choose(Math.max(10, tenths + 1) / 10)}>
            <Plus size={17} />
          </button>
        </div>
      </div>
      {invalid && <p role="alert" className="text-error text-sm">Enter 1.0 to 5.0 in steps of 0.1.</p>}
      <div className="rating-stars">
        {[1, 2, 3, 4, 5].map(star => {
          const percent = Math.min(100, Math.max(0, (tenths - (star - 1) * 10) * 10));
          return (
            <button key={star} type="button" aria-label={`Rate ${star} out of 5 stars`}
              onClick={() => choose(star)}>
              <Star aria-hidden="true" />
              <Star aria-hidden="true" fill="currentColor" style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }} />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
