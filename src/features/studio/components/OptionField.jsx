import { memo } from 'react';
import { Loader2, Wand2 } from 'lucide-react';
import { Segmented, TextField } from '@/components/kit';

/** 'one-pieces' -> 'One-piece', '2k' -> '2K', 'balanced' -> 'Balanced'. Labels written by hand are kept. */
export function prettyOption({ label, value }) {
  if (label === 'Auto-detect') return 'Auto';
  if (label !== value) return label;
  if (/^\d+k$/i.test(value)) return value.toUpperCase();
  const t = value.replace(/-pieces$/, '-piece').replace(/-/g, '‑');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const isShort = (options) => options.length <= 5 && options.every((o) => prettyOption(o).length <= 12);

/**
 * One workflow setting. Short option lists are one-click chips, long ones are a list of choices,
 * text is a text field. onChange(key, value) is shared by every field.
 */
function OptionField({ field, value, onChange, onSuggest, suggesting, disabled }) {
  if (field.type === 'text') {
    return (
      <TextField
        className="st-opt st-opt--wide"
        label={field.label}
        placeholder={field.placeholder}
        value={value ?? ''}
        maxLength={300}
        disabled={disabled}
        onChange={(e) => onChange(field.key, e.target.value)}
        trailing={
          onSuggest && (
            <button
              type="button"
              disabled={disabled || suggesting}
              onClick={() => onSuggest(field.key)}
              title={value?.trim() ? 'Improve prompt with AI' : 'Generate prompt with AI'}
              aria-label={value?.trim() ? 'Improve prompt with AI' : 'Generate prompt with AI'}
            >
              {suggesting ? <Loader2 className="ui-spin" /> : <Wand2 />}
            </button>
          )
        }
      />
    );
  }

  const options = field.options.map((o) => ({ value: o.value, label: prettyOption(o) }));

  if (isShort(field.options)) {
    return (
      <div className="st-opt" aria-disabled={disabled || undefined}>
        <span className="st-opt-label">{field.label}</span>
        <Segmented role="radiogroup" label={field.label} value={value ?? ''} options={options} onChange={(v) => !disabled && onChange(field.key, v)} block />
      </div>
    );
  }

  return (
    <fieldset className="st-opt st-opt--wide st-choices" disabled={disabled}>
      <legend className="st-opt-label">{field.label}</legend>
      {options.map((o) => (
        <label key={o.value} className="st-choice" data-on={o.value === value || undefined}>
          <input type="radio" name={field.key} value={o.value} checked={o.value === value} onChange={() => onChange(field.key, o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export default memo(OptionField);
