import { fitLabel, labelBox, pointsAttr } from '@/lib/cemetery-map/geometry';
import { MAP_COLORS } from '@/lib/cemetery-map/look';
import type { CemeteryMapFrame, MapPoint } from '@/lib/cemetery-map/types';

/** 保存する前の枠 */
export interface CemeteryMapDraft {
  key: string;
  corners: MapPoint[];
  label: string;
}

/** 場所を決める時の候補の枠 */
export function CemeteryMapCandidates({ frames }: { frames: CemeteryMapFrame[] }) {
  return (
    <g pointerEvents="none" fill="none" strokeLinejoin="round">
      {frames.map((frame) => (
        <polygon
          key={frame.id}
          data-candidate-frame={frame.id}
          points={pointsAttr(frame.corners)}
          stroke={MAP_COLORS.selected}
          strokeWidth="3"
          strokeDasharray="6 4"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}

export function CemeteryMapDrafts({
  drafts,
  isMovable,
}: {
  drafts: CemeteryMapDraft[];
  isMovable: boolean;
}) {
  return (
    <g strokeLinejoin="round">
      {drafts.map((draft) => {
        const box = labelBox(draft.corners);
        const { size, lines } = fitLabel(draft.label, box.w, box.h);
        return (
          <g key={draft.key} data-draft={draft.key} className={isMovable ? 'cursor-move' : undefined}>
            <polygon
              points={pointsAttr(draft.corners)}
              fill={MAP_COLORS.halo}
              stroke={MAP_COLORS.mark}
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />
            {draft.label && (
              <text
                transform={`translate(${box.at[0]} ${box.at[1]}) rotate(${box.angle})`}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={size}
                fontWeight="700"
                fill={MAP_COLORS.mark}
                pointerEvents="none"
              >
                {lines.map((line, index) => (
                  <tspan key={index} x="0" y={(index - (lines.length - 1) / 2) * size * 1.05}>
                    {line}
                  </tspan>
                ))}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}
