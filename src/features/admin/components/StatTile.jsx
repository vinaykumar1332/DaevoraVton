import { formatNumber } from '@/lib/format.js';
import { useCountUp } from '@/hooks/useCountUp.js';

/** KPI tile; numeric values count up when they change. */
export default function StatTile({ icon, label, value, format = formatNumber, foot, index = 0, children }) {
  const numeric = typeof value === 'number';
  const n = useCountUp(numeric ? value : null);
  return (
    <div className="adm-stat ui-glass ui-lift ui-rise" style={{ '--d': `${index * 60}ms` }}>
      <div className="adm-stat-top">
        <span className="adm-kicker">{label}</span>
        <span className="ui-section-icon">{icon}</span>
      </div>
      <div className="adm-stat-value">{numeric ? format(n) : value}</div>
      {children}
      <div className="adm-stat-foot">{foot}</div>
    </div>
  );
}
