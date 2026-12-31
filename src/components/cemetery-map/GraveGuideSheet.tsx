import type { Ref } from 'react';
import {
  boundsOf,
  contentBounds,
  fitLabel,
  pointsAttr,
  unionBounds,
  type MapBounds,
} from '@/lib/cemetery-map/geometry';
import {
  aroundView,
  fitBox,
  fitText,
  pointerTo,
  type GuidePlotMap,
  type PaperBox,
  type PaperPoint,
} from '@/lib/cemetery-map/guide';
import { MAP_COLORS, PLAIN_LOOK } from '@/lib/cemetery-map/look';
import { areaText, plotNumberText } from '@/lib/cemetery-map/naming';
import type { CemeteryMap, CemeteryMapFrame, CemeteryMapLocation } from '@/lib/cemetery-map/types';
import { BaseLayer, FrameLayer, NameLayer, NumberLayer } from './CemeteryMapLayers';

/** 紙の寸法（mm） */
const LEFT = 10;
const RIGHT = 200;
const WIDTH = RIGHT - LEFT;
const WHOLE: PaperBox = { x: LEFT, y: 39, w: WIDTH, h: 133 };
const DETAIL: PaperBox = { x: LEFT, y: 180, w: WIDTH, h: 95 };
const INK = '#1a1a1a';
const FONT = "'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Noto Sans JP', sans-serif";
const MINCHO = "'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', serif";

const viewBox = ([x1, y1, x2, y2]: MapBounds) => [x1, y1, x2 - x1, y2 - y1].join(' ');
const centerOf = ([x1, y1, x2, y2]: MapBounds) => ({ x: (x1 + x2) / 2, y: (y1 + y2) / 2 });

function overlaps(a: MapBounds, b: MapBounds) {
  return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

function Border({ box }: { box: PaperBox }) {
  return (
    <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="none" stroke={INK} strokeWidth="0.3" />
  );
}

function Caption({ y, children }: { y: number; children: string }) {
  return (
    <text x={LEFT} y={y} fontSize="3.4">
      {children}
    </text>
  );
}

function Pointer({
  target,
  gap,
  area,
  avoid,
}: {
  target: PaperPoint;
  gap: number;
  area: PaperBox;
  avoid: PaperPoint[];
}) {
  return (
    <polygon
      points={pointsAttr(pointerTo(target, gap, area, avoid))}
      fill={MAP_COLORS.mark}
      stroke={MAP_COLORS.halo}
      strokeWidth="0.8"
      strokeLinejoin="round"
      paintOrder="stroke"
    />
  );
}

/** 霊園の全体。around がある時は、下の図の範囲を点線で囲む */
function WholeMap({
  map,
  targets,
  around,
}: {
  map: CemeteryMap;
  targets: CemeteryMapFrame[];
  around: MapBounds | null;
}) {
  const bounds = contentBounds(map);
  const box = fitBox(bounds, WHOLE);
  const mm = 1 / box.scale;
  const centers = targets.map((frame) => centerOf(boundsOf(frame.corners)));
  const first = centers[0];
  const toPaper = ({ x, y }: PaperPoint) => ({
    x: box.x + (x - bounds[0]) * box.scale,
    y: box.y + (y - bounds[1]) * box.scale,
  });
  const names = [
    ...map.base.sections.flatMap(({ labelAt }) => (labelAt ? [labelAt] : [])),
    ...map.base.landmarks.map(({ at }) => at),
  ].map(([x, y]) => toPaper({ x, y }));
  return (
    <>
      <svg {...frameOf(box)} viewBox={viewBox(bounds)}>
        <BaseLayer map={map} />
        <FrameLayer frames={map.frames} statuses={null} prefix="guide-whole" />
        <NameLayer map={map} zoom={0.14 * mm} minSize={9} />
        {around && (
          <rect
            data-guide-area
            x={around[0]}
            y={around[1]}
            width={around[2] - around[0]}
            height={around[3] - around[1]}
            fill="none"
            stroke={INK}
            strokeWidth={0.5 * mm}
            strokeDasharray={`${1.6 * mm} ${1 * mm}`}
          />
        )}
        {centers.map(({ x, y }, i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={1.3 * mm}
            fill={MAP_COLORS.mark}
            stroke={MAP_COLORS.halo}
            strokeWidth={0.5 * mm}
          />
        ))}
      </svg>
      <Border box={box} />
      {first && (
        <Pointer target={toPaper(first)} gap={2} area={box} avoid={names} />
      )}
    </>
  );
}

const frameOf = ({ x, y, w, h }: PaperBox) => ({ x, y, width: w, height: h });

/** お墓のまわり */
function AroundMap({
  map,
  targets,
  around,
}: {
  map: CemeteryMap;
  targets: CemeteryMapFrame[];
  around: MapBounds;
}) {
  const near = map.frames.filter((frame) => overlaps(boundsOf(frame.corners), around));
  const scale = DETAIL.w / (around[2] - around[0]);
  const first = targets[0] && boundsOf(targets[0].corners);
  const toPaper = ({ x, y }: PaperPoint) => ({
    x: DETAIL.x + (x - around[0]) * scale,
    y: DETAIL.y + (y - around[1]) * scale,
  });
  return (
    <>
      <svg data-guide-around {...frameOf(DETAIL)} viewBox={viewBox(around)}>
        <rect
          x={around[0]}
          y={around[1]}
          width={around[2] - around[0]}
          height={around[3] - around[1]}
          fill={MAP_COLORS.paper}
        />
        <BaseLayer map={map} />
        <FrameLayer frames={near} statuses={null} prefix="guide-around" />
        {targets.map((frame) => (
          <polygon
            key={frame.id}
            data-guide-target={frame.id}
            points={pointsAttr(frame.corners)}
            fill={MAP_COLORS.markFill}
            stroke={MAP_COLORS.mark}
            strokeWidth={1.2 / scale}
            strokeLinejoin="round"
          />
        ))}
        <NumberLayer frames={near} />
        <NameLayer map={map} zoom={0.3 / scale} />
      </svg>
      <Border box={DETAIL} />
      {first && (
        <Pointer
          target={toPaper(centerOf(first))}
          gap={(Math.max(first[2] - first[0], first[3] - first[1]) / 2) * scale + 1.5}
          area={DETAIL}
          avoid={near.map((frame) => toPaper(centerOf(boundsOf(frame.corners))))}
        />
      )}
    </>
  );
}

/** 建物の中の並び */
function InsideMap({ plotMap }: { plotMap: GuidePlotMap }) {
  const { columns, rows, cells } = plotMap;
  const box = fitBox([0, 0, columns, rows], DETAIL);
  const size = box.scale;
  const placed = cells.map((cell) => ({
    ...cell,
    x: box.x + cell.col * size,
    y: box.y + cell.row * size,
  }));
  const target = placed.find((cell) => cell.isTarget);
  const middle = ({ x, y }: PaperPoint) => ({ x: x + size / 2, y: y + size / 2 });
  return (
    <>
      {[...placed.filter((cell) => !cell.isTarget), ...placed.filter((cell) => cell.isTarget)].map(
        ({ row, col, label, isTarget, x, y }) => {
          const text = fitLabel(label, size, size);
          return (
            <g key={`${row}-${col}`} data-guide-cell={isTarget ? 'target' : 'other'}>
              <rect
                x={x}
                y={y}
                width={size}
                height={size}
                fill={isTarget ? MAP_COLORS.markFill : PLAIN_LOOK.fill}
                stroke={isTarget ? MAP_COLORS.mark : PLAIN_LOOK.line}
                strokeWidth={isTarget ? 1 : 0.2}
              />
              {text.lines.map((line, i) => (
                <text
                  key={i}
                  x={x + size / 2}
                  y={y + size / 2 + (i - (text.lines.length - 1) / 2) * text.size * 1.05}
                  dy=".35em"
                  fontSize={text.size}
                  textAnchor="middle"
                >
                  {line}
                </text>
              ))}
            </g>
          );
        }
      )}
      {target && (
        <Pointer
          target={middle(target)}
          gap={size / 2 + 1}
          area={DETAIL}
          avoid={placed.map(middle)}
        />
      )}
    </>
  );
}

interface GraveGuideSheetProps {
  map: CemeteryMap;
  location: CemeteryMapLocation;
  /** 建物の中の並び。null の時は、まわりの地図を出す */
  plotMap: GuidePlotMap | null;
  showName: boolean;
  printedOn: string;
  ref?: Ref<SVGSVGElement>;
}

/** お渡しする紙（A4縦）。座標はmm。見本にも印刷にも、この同じ図を使う */
export function GraveGuideSheet({
  map,
  location,
  plotMap,
  showName,
  printedOn,
  ref,
}: GraveGuideSheetProps) {
  const targets = map.frames.filter((frame) => location.frameIds.includes(frame.id));
  const around =
    plotMap || targets.length === 0
      ? null
      : aroundView(
          unionBounds(targets.map((frame) => boundsOf(frame.corners))),
          DETAIL.w / DETAIL.h
        );
  const place = [location.period, areaText(location.sectionTitle), plotNumberText(location)]
    .filter(Boolean)
    .join(' ');
  const subject =
    showName && location.contractorName ? `${place} ／ ${location.contractorName} 様` : place;

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 210 297"
      role="img"
      aria-label="お墓のご案内"
      fontFamily={FONT}
      fill={INK}
      className="block h-auto w-full"
    >
      <rect width="210" height="297" fill="#ffffff" />
      <text x="105" y="19" fontSize="9" textAnchor="middle" fontFamily={MINCHO} fontWeight="bold">
        お墓のご案内
      </text>
      <text
        data-guide-subject
        x="105"
        y="29"
        fontSize={fitText(subject, WIDTH, 6)}
        textAnchor="middle"
        fontWeight="bold"
      >
        {subject}
      </text>
      <Caption y={37}>
        {around ? '霊園の全体（点線の中を、下の図で大きくしています）' : '霊園の全体'}
      </Caption>
      <WholeMap map={map} targets={targets} around={around} />
      <Caption y={178}>
        {plotMap ? `${plotMap.title}の中（太い枠がお墓です）` : 'お墓のまわり（太い枠がお墓です）'}
      </Caption>
      {plotMap && <InsideMap plotMap={plotMap} />}
      {around && <AroundMap map={map} targets={targets} around={around} />}
      {plotMap && (
        <text x={LEFT} y="280" fontSize="3.2">
          並びを示す図です。実際の向きと違うことがあります
        </text>
      )}
      <text x={LEFT} y="288" fontSize="4.2">
        黒崎小嶺霊園
      </text>
      <text x={RIGHT} y="288" fontSize="3.4" textAnchor="end">
        印刷日 {printedOn}
      </text>
    </svg>
  );
}
