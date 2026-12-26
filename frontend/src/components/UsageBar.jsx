import { Tooltip } from 'antd';
import { formatPercent } from '../utils/format';

/** A thin bar with its value next to it. */
export function UsageBar({ percent, tooltip }) {
  return (
    <Tooltip title={tooltip}>
      <div className="usage-bar">
        <div className="usage-track"><div style={{ width: `${Math.min(percent ?? 0, 100)}%` }} /></div>
        <span>{formatPercent(percent)}</span>
      </div>
    </Tooltip>
  );
}
