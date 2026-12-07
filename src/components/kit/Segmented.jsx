import { cx } from './utils.js';

/**
 * Equal-width options with a sliding thumb.
 * role="tablist" (default) for views, role="radiogroup" for a value choice.
 * options: [{ value, label, icon?, count? }]
 */
export function Segmented({ value, options, onChange, label, block, role = 'tablist', className }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const isRadio = role === 'radiogroup';
  return (
    <div className={cx('ui-seg', block && 'ui-seg--block', className)} role={role} aria-label={label} style={{ '--n': options.length, '--i': index }}>
      <span className="ui-seg-thumb" aria-hidden="true" />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role={isRadio ? 'radio' : 'tab'}
            aria-checked={isRadio ? on : undefined}
            aria-selected={isRadio ? undefined : on}
            className="ui-seg-opt"
            onClick={() => onChange(o.value)}
          >
            {o.icon}
            <span>{o.label}</span>
            {o.count != null && <span className="ui-seg-count">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
