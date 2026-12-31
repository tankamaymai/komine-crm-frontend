import { boundsOf, pointsAttr } from '@/lib/cemetery-map/geometry';
import { MAP_COLORS } from '@/lib/cemetery-map/look';
import type { CemeteryMapFrame, CemeteryMapSection } from '@/lib/cemetery-map/types';

/** どれだけ引いても画面の上で同じ大きさに見える点 */
function Dot({ x, y }: { x: number; y: number }) {
  const line = { x1: x, y1: y, x2: x + 0.01, y2: y, strokeLinecap: 'round' as const };
  return (
    <g className="hidden group-data-[far]/map:block">
      <line {...line} stroke={MAP_COLORS.halo} strokeWidth="26" vectorEffect="non-scaling-stroke" />
      <line {...line} stroke={MAP_COLORS.mark} strokeWidth="18" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

interface CemeteryMapMarkProps {
  frames: CemeteryMapFrame[];
  /** 枠が決まっていない時に示す区の範囲 */
  section: CemeteryMapSection | undefined;
}

export function CemeteryMapMark({ frames, section }: CemeteryMapMarkProps) {
  if (frames.length === 0) {
    if (!section || section.outline.length === 0) return null;
    return (
      <g data-marked-section={section.key} pointerEvents="none" fill="none" strokeLinejoin="round">
        {section.outline.map((outline, index) => (
          <polygon
            key={index}
            points={pointsAttr(outline)}
            stroke={MAP_COLORS.mark}
            strokeWidth="3"
            strokeDasharray="10 6"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    );
  }
  return (
    <g pointerEvents="none" fill="none" strokeLinejoin="round">
      {frames.map((frame) => {
        const [x1, y1, x2, y2] = boundsOf(frame.corners);
        return (
          <g key={frame.id} data-marked-frame={frame.id}>
            <polygon
              points={pointsAttr(frame.corners)}
              stroke={MAP_COLORS.halo}
              strokeWidth="10"
              vectorEffect="non-scaling-stroke"
            />
            <polygon
              points={pointsAttr(frame.corners)}
              stroke={MAP_COLORS.mark}
              strokeWidth="5"
              vectorEffect="non-scaling-stroke"
            />
            <Dot x={(x1 + x2) / 2} y={(y1 + y2) / 2} />
          </g>
        );
      })}
    </g>
  );
}
