import { memo } from 'react';
import { fitLabel, labelBox, pointsAttr } from '@/lib/cemetery-map/geometry';
import { MAP_COLORS, PLAIN_LOOK, SHAPE_LOOK, STATUS_LOOK } from '@/lib/cemetery-map/look';
import type {
  CemeteryFrameStatuses,
  CemeteryFrameStatus,
  CemeteryMap,
  CemeteryMapFrame,
  CemeteryMapShape,
  MapPoint,
} from '@/lib/cemetery-map/types';

/** 番号の無い枠など、番号が多すぎて読めない枠には書かない */
const MAX_NUMBERS_IN_FRAME = 12;

export const paintId = (prefix: string, pattern: 'stripe' | 'half') => `${prefix}-${pattern}`;

export function StatusPaints({ prefix }: { prefix: string }) {
  const { reserved, contracted, vacant } = STATUS_LOOK;
  return (
    <defs>
      <pattern
        id={paintId(prefix, 'stripe')}
        width="2.4"
        height="2.4"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="2.4" height="2.4" fill={reserved.fill} />
        <rect width="0.7" height="2.4" fill={reserved.line} opacity="0.55" />
      </pattern>
      <linearGradient id={paintId(prefix, 'half')}>
        <stop offset="50%" stopColor={contracted.fill} />
        <stop offset="50%" stopColor={vacant.fill} />
      </linearGradient>
    </defs>
  );
}

export function statusPaint(status: CemeteryFrameStatus, prefix: string): string {
  const { fill, pattern } = STATUS_LOOK[status];
  return pattern ? `url(#${paintId(prefix, pattern)})` : fill;
}

/** 空きの○、売却不可の×。塗りの色が見分けにくい人のための印 */
export function StatusMarkShape({
  status,
  at: [x, y],
  radius,
}: {
  status: CemeteryFrameStatus;
  at: MapPoint;
  radius: number;
}) {
  const { mark, line } = STATUS_LOOK[status];
  if (!mark) return null;
  const width = radius * 0.16;
  if (mark === 'circle') {
    return <circle cx={x} cy={y} r={radius} fill="none" stroke={line} strokeWidth={width} />;
  }
  return (
    <path
      d={`M${x - radius} ${y - radius}l${radius * 2} ${radius * 2}m0 ${-radius * 2}l${-radius * 2} ${radius * 2}`}
      stroke={line}
      strokeWidth={width}
      fill="none"
    />
  );
}

function Shapes({ shapes }: { shapes: CemeteryMapShape[] }) {
  return SHAPE_LOOK.map(([kind, fill, line]) => {
    const same = shapes.filter((shape) => shape.kind === kind);
    if (same.length === 0) return null;
    // つながった道の境目に線が入らないよう、縁を全部描いてから塗る
    return (
      <g key={kind} strokeLinejoin="round">
        {line &&
          same.map((shape, i) =>
            shape.width ? (
              <polyline
                key={`line-${i}`}
                points={pointsAttr(shape.points)}
                fill="none"
                stroke={line}
                strokeWidth={shape.width + 1.6}
                strokeLinecap={shape.cap ?? 'round'}
              />
            ) : (
              <polygon
                key={`line-${i}`}
                points={pointsAttr(shape.points)}
                fill="none"
                stroke={line}
                strokeWidth={kind === 'building' ? 1.6 : 1.2}
              />
            )
          )}
        {same.map((shape, i) =>
          shape.width ? (
            <polyline
              key={`fill-${i}`}
              points={pointsAttr(shape.points)}
              fill="none"
              stroke={fill}
              strokeWidth={shape.width}
              strokeLinecap={shape.cap ?? 'round'}
            />
          ) : (
            <polygon key={`fill-${i}`} points={pointsAttr(shape.points)} fill={fill} />
          )
        )}
      </g>
    );
  });
}

/** 道・建物・区の地色。押しても何も起きない */
export const BaseLayer = memo(function BaseLayer({ map }: { map: CemeteryMap }) {
  const { shapes, sections } = map.base;
  return (
    <g pointerEvents="none">
      <Shapes shapes={shapes.filter((shape) => !shape.over)} />
      <g fill={MAP_COLORS.area} stroke={MAP_COLORS.areaLine} strokeWidth="0.5">
        {sections.flatMap((section) =>
          section.outline.map((points, i) => (
            <polygon key={`${section.key}-${i}`} points={pointsAttr(points)} />
          ))
        )}
      </g>
      <Shapes shapes={shapes.filter((shape) => shape.over)} />
    </g>
  );
});

function Frame({
  frame,
  status,
  prefix,
}: {
  frame: CemeteryMapFrame;
  status: CemeteryFrameStatus | null;
  prefix: string;
}) {
  const look = status ? STATUS_LOOK[status] : null;
  return (
    <polygon
      data-frame-id={frame.id}
      points={pointsAttr(frame.corners)}
      fill={status ? statusPaint(status, prefix) : PLAIN_LOOK.fill}
      stroke={look?.line ?? PLAIN_LOOK.line}
      strokeDasharray={look?.dashed ? '1.4 1' : undefined}
    />
  );
}

export const FrameLayer = memo(function FrameLayer({
  frames,
  statuses,
  prefix,
}: {
  frames: CemeteryMapFrame[];
  statuses: CemeteryFrameStatuses | null;
  prefix: string;
}) {
  const statusOf = (id: string) => (statuses ? (statuses[id] ?? 'unlinked') : null);
  return (
    <>
      <g
        strokeWidth="0.5"
        className="cursor-pointer group-data-[near]/map:[stroke-width:0.2]"
      >
        {frames.map((frame) => (
          <Frame key={frame.id} frame={frame} status={statusOf(frame.id)} prefix={prefix} />
        ))}
      </g>
      <g pointerEvents="none" opacity="0.7" className="group-data-[far]/map:hidden">
        {frames.map((frame) => {
          const status = statusOf(frame.id);
          if (!status || !STATUS_LOOK[status].mark) return null;
          const { at, w, h } = labelBox(frame.corners);
          return (
            <StatusMarkShape key={frame.id} status={status} at={at} radius={Math.min(w, h) * 0.42} />
          );
        })}
      </g>
    </>
  );
});

/** 墓所の番号。引いている時は読めないので隠す */
export const NumberLayer = memo(function NumberLayer({ frames }: { frames: CemeteryMapFrame[] }) {
  return (
    <g
      pointerEvents="none"
      fill={MAP_COLORS.number}
      textAnchor="middle"
      className="select-none group-data-[far]/map:hidden"
    >
      {frames.map((frame) => {
        if (frame.kind !== 'grave' || !frame.label) return null;
        if (frame.label.split('・').length > MAX_NUMBERS_IN_FRAME) return null;
        const { at, angle, w, h } = labelBox(frame.corners);
        const { size, lines } = fitLabel(frame.label, w, h);
        return (
          <g
            key={frame.id}
            fontSize={size.toFixed(2)}
            transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${angle.toFixed(1)})`}
          >
            {lines.map((line, i) => (
              <text key={i} y={((i - (lines.length - 1) / 2) * size * 1.05).toFixed(2)} dy=".35em">
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
});

/** 区の名前と目印。zoom = 字の大きさの倍率（紙では図の縮尺に合わせて変える）、minSize = 倍率を掛ける前の最低の大きさ */
export const NameLayer = memo(function NameLayer({
  map,
  zoom = 1,
  minSize = 0,
}: {
  map: CemeteryMap;
  zoom?: number;
  minSize?: number;
}) {
  const { landmarks, sections } = map.base;
  const place = ([x, y]: MapPoint, angle = 0) =>
    `translate(${x} ${y})${angle ? ` rotate(${angle})` : ''}${zoom === 1 ? '' : ` scale(${zoom})`}`;
  return (
    <g
      pointerEvents="none"
      textAnchor="middle"
      stroke={MAP_COLORS.halo}
      strokeLinejoin="round"
      paintOrder="stroke"
      className="select-none"
    >
      <g fill={MAP_COLORS.landmark} strokeWidth="2.4">
        {landmarks.map((landmark, i) => (
          <text
            key={i}
            transform={place(landmark.at, landmark.angle)}
            fontSize={Math.max(minSize, landmark.size ?? 9)}
            dy=".35em"
          >
            {landmark.label}
          </text>
        ))}
      </g>
      <g fill={MAP_COLORS.sectionName} strokeWidth="4" fontWeight="bold">
        {sections.map(
          (section) =>
            section.labelAt && (
              <text
                key={section.key}
                transform={place(section.labelAt, section.angle)}
                fontSize={Math.max(minSize, section.size ?? 15)}
                dy=".35em"
              >
                {section.title}
              </text>
            )
        )}
      </g>
    </g>
  );
});
