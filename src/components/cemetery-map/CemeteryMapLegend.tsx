import { useId } from 'react';
import { STATUS_LABELS, STATUS_LOOK, STATUS_ORDER } from '@/lib/cemetery-map/look';
import { StatusMarkShape, StatusPaints, statusPaint } from './CemeteryMapLayers';

export function CemeteryMapLegend() {
  const prefix = `legend${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-hai-dark">
      {STATUS_ORDER.map((status, i) => (
        <li key={status} className="inline-flex items-center gap-1.5">
          <svg viewBox="0 0 10 10" className="h-4 w-4" aria-hidden="true">
            {i === 0 && <StatusPaints prefix={prefix} />}
            <rect
              x="0.5"
              y="0.5"
              width="9"
              height="9"
              fill={statusPaint(status, prefix)}
              stroke={STATUS_LOOK[status].line}
              strokeWidth="0.8"
              strokeDasharray={STATUS_LOOK[status].dashed ? '1.8 1.2' : undefined}
            />
            <StatusMarkShape status={status} at={[5, 5]} radius={3} />
          </svg>
          {STATUS_LABELS[status]}
        </li>
      ))}
    </ul>
  );
}
