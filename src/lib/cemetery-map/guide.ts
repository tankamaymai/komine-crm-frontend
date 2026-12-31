import { overlayLayoutWithPlots } from '@/lib/plot-maps/overlay';
import { placeCells } from '@/lib/plot-maps/positions';
import type {
  PlotMapCellPosition,
  PlotMapDefinition,
  PlotMapOverlayPlot,
} from '@/lib/plot-maps/types';
import { textWidth, type MapBounds } from './geometry';
import type { MapPoint } from './types';

/** 紙の上の四角（mm） */
export interface PaperBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 紙の上の点（mm） */
export interface PaperPoint {
  x: number;
  y: number;
}

/** まわりの図に入れる、最低限の横幅（地図の座標）。墓所およそ13個分 */
const AROUND_WIDTH = 140;
/** 大きな建物でも、まわりが見えるように付ける余白の倍率 */
const AROUND_MARGIN = 2.2;

/** 縦横比を保って、枠の真ん中に収める。scale = 地図の1が何mmか */
export function fitBox(bounds: MapBounds, box: PaperBox): PaperBox & { scale: number } {
  const width = bounds[2] - bounds[0];
  const height = bounds[3] - bounds[1];
  const scale = Math.min(box.w / width, box.h / height);
  const w = width * scale;
  const h = height * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, scale };
}

/** お墓を真ん中にした、まわりの範囲。aspect = 紙の枠の 横÷縦 */
export function aroundView([x1, y1, x2, y2]: MapBounds, aspect: number): MapBounds {
  const width = Math.max(
    AROUND_WIDTH,
    (x2 - x1) * AROUND_MARGIN,
    (y2 - y1) * AROUND_MARGIN * aspect
  );
  const height = width / aspect;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  return [cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2];
}

/** 一行で幅に収まる字の大きさ（mm） */
export const fitText = (text: string, width: number, max: number): number =>
  Math.min(max, (width * 0.97) / Math.max(1, textWidth(text)));

const DIAGONAL = Math.SQRT1_2;
/** 矢印を置く向き。上から指すのを基本にし、枠からはみ出す時だけ次を試す */
const DIRECTIONS: MapPoint[] = [
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
  [DIAGONAL, DIAGONAL],
  [-DIAGONAL, DIAGONAL],
  [DIAGONAL, -DIAGONAL],
  [-DIAGONAL, -DIAGONAL],
];
const ARROW_LENGTH = 13;
/** 先端からの距離と、軸からの幅（mm） */
const ARROW: MapPoint[] = [
  [0, 0],
  [5, 3],
  [5, 1.3],
  [ARROW_LENGTH, 1.3],
  [ARROW_LENGTH, -1.3],
  [5, -1.3],
  [5, -3],
];

/** 番号や名前の中心が矢印の軸からこれより近いと、字が隠れる（mm） */
const LETTER_ROOM = 4;

/**
 * target を gap だけ離れた所から指す矢印。全部が area の中に入る向きのうち、
 * avoid（番号や名前の中心）を隠す数が一番少ないものを選ぶ
 */
export function pointerTo(
  target: PaperPoint,
  gap: number,
  area: PaperBox,
  avoid: PaperPoint[] = []
): MapPoint[] {
  const isInside = ([x, y]: MapPoint) =>
    x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h;
  const arrows = DIRECTIONS.map(([dx, dy]) => ({
    points: ARROW.map(([away, side]): MapPoint => [
      target.x + dx * (gap + away) - dy * side,
      target.y + dy * (gap + away) + dx * side,
    ]),
    hidden: avoid.filter(({ x, y }) => {
      const away = (x - target.x) * dx + (y - target.y) * dy - gap;
      const side = (x - target.x) * dy - (y - target.y) * dx;
      return away > 0 && away < ARROW_LENGTH + 1 && Math.abs(side) < LETTER_ROOM;
    }).length,
  }));
  const inside = arrows.filter(({ points }) => points.every(isInside));
  const candidates = inside.length > 0 ? inside : arrows;
  return candidates.reduce((best, arrow) => (arrow.hidden < best.hidden ? arrow : best)).points;
}

/** 紙に載せる区画図。ほかの家の名前や契約の状態は持たせない */
export interface GuidePlotMap {
  title: string;
  columns: number;
  rows: number;
  cells: Array<{ row: number; col: number; label: string; isTarget: boolean }>;
}

/** 案内する区画が区画図の中に見つからなければ null */
export function guidePlotMap(
  definition: PlotMapDefinition,
  data: { plots: PlotMapOverlayPlot[]; positions: PlotMapCellPosition[] },
  physicalPlotId: string
): GuidePlotMap | null {
  const { title, columns, rows, sectionKeys } = definition;
  const placed = placeCells(definition, data.positions);
  const cells = overlayLayoutWithPlots(placed, sectionKeys, data.plots).map((cell) => ({
    row: cell.row,
    col: cell.col,
    label: cell.plotLabel,
    isTarget: cell.physicalPlotId === physicalPlotId,
  }));
  return cells.some((cell) => cell.isTarget) ? { title, columns, rows, cells } : null;
}
