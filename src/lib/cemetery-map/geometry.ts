import type { CemeteryMap, MapPoint } from './types';

/** 左・上・右・下（地図の座標） */
export type MapBounds = [number, number, number, number];

export interface ScreenSize {
  width: number;
  height: number;
}

/** k = 地図の1が画面の何pxか。cx, cy = 画面の真ん中に来る地図の座標 */
export interface MapView {
  k: number;
  cx: number;
  cy: number;
}

export const MAX_SCALE = 24;
/** これより引いている時は番号が読めないので隠す */
export const LABEL_SCALE = 1.3;
/** これより寄っている時は、枠の線が太く見えすぎるので細くする */
export const NEAR_SCALE = 5;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function boundsOf(points: MapPoint[]): MapBounds {
  const box: MapBounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
}

export const unionBounds = (list: MapBounds[]): MapBounds =>
  boundsOf(
    list.flatMap(([x1, y1, x2, y2]): MapPoint[] => [
      [x1, y1],
      [x2, y2],
    ])
  );

/** 描いてあるもの全部が入る範囲。用紙の外にはみ出した分は数えない */
export function contentBounds(map: CemeteryMap): MapBounds {
  const box = boundsOf([
    ...map.base.shapes.flatMap((shape) => shape.points),
    ...map.base.sections.flatMap((section) => section.outline.flat()),
    ...map.frames.flatMap((frame) => frame.corners),
  ]);
  if (!Number.isFinite(box[0])) return [0, 0, map.width, map.height];
  return [
    Math.max(0, box[0]),
    Math.max(0, box[1]),
    Math.min(map.width, box[2]),
    Math.min(map.height, box[3]),
  ];
}

/** 指定した範囲が、少しの余白を付けて画面に入る見え方 */
export function viewOf(bounds: MapBounds, size: ScreenSize, pad = 1.03): MapView {
  const width = Math.max(1, bounds[2] - bounds[0]) * pad;
  const height = Math.max(1, bounds[3] - bounds[1]) * pad;
  return {
    k: Math.min(MAX_SCALE, size.width / width, size.height / height),
    cx: (bounds[0] + bounds[2]) / 2,
    cy: (bounds[1] + bounds[3]) / 2,
  };
}

export const fitView = (bounds: MapBounds, size: ScreenSize): MapView => viewOf(bounds, size);

/** 全体が入る時は真ん中に固定し、寄るほど端まで動かせるようにする */
function clampCenter(center: number, low: number, high: number, visible: number): number {
  const margin = (visible / 2) * Math.min(1, visible / Math.max(1, high - low));
  const middle = (low + high) / 2;
  return clamp(center, Math.min(middle, low + margin), Math.max(middle, high - margin));
}

export function clampView(view: MapView, bounds: MapBounds, size: ScreenSize): MapView {
  const k = clamp(view.k, fitView(bounds, size).k, MAX_SCALE);
  return {
    k,
    cx: clampCenter(view.cx, bounds[0], bounds[2], size.width / k),
    cy: clampCenter(view.cy, bounds[1], bounds[3], size.height / k),
  };
}

/** 画面の点 point の下にある場所を動かさずに、大きさだけ変える */
export function zoomAt(
  view: MapView,
  factor: number,
  point: { x: number; y: number },
  bounds: MapBounds,
  size: ScreenSize
): MapView {
  const k = clamp(view.k * factor, fitView(bounds, size).k, MAX_SCALE);
  const dx = point.x - size.width / 2;
  const dy = point.y - size.height / 2;
  return clampView(
    { k, cx: view.cx + dx / view.k - dx / k, cy: view.cy + dy / view.k - dy / k },
    bounds,
    size
  );
}

/** 画面で dx, dy（px）だけつかんで動かす */
export const panBy = (view: MapView, dx: number, dy: number): MapView => ({
  ...view,
  cx: view.cx - dx / view.k,
  cy: view.cy - dy / view.k,
});

export const viewBoxOf = (view: MapView, size: ScreenSize): string =>
  [
    view.cx - size.width / view.k / 2,
    view.cy - size.height / view.k / 2,
    size.width / view.k,
    size.height / view.k,
  ].join(' ');

export function isInView(bounds: MapBounds, view: MapView, size: ScreenSize): boolean {
  const halfWidth = size.width / view.k / 2;
  const halfHeight = size.height / view.k / 2;
  return (
    bounds[0] >= view.cx - halfWidth &&
    bounds[2] <= view.cx + halfWidth &&
    bounds[1] >= view.cy - halfHeight &&
    bounds[3] <= view.cy + halfHeight
  );
}

export const pointsAttr = (points: MapPoint[]): string =>
  points.map((point) => point.map((value) => +value.toFixed(1)).join(',')).join(' ');

export interface LabelBox {
  at: MapPoint;
  angle: number;
  w: number;
  h: number;
}

/** 枠（4つの角）の向きに沿って、逆さにならない向きで番号を置く場所 */
export function labelBox(corners: MapPoint[]): LabelBox {
  const [a, b, c, d] = corners as [MapPoint, MapPoint, MapPoint, MapPoint];
  const middle = (p: MapPoint, q: MapPoint): MapPoint => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const length = ([p, q]: [MapPoint, MapPoint]) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  const angleOf = ([p, q]: [MapPoint, MapPoint]) => {
    let angle = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
    if (angle > 90) angle -= 180;
    if (angle <= -90) angle += 180;
    return angle;
  };
  const u: [MapPoint, MapPoint] = [middle(d, a), middle(b, c)];
  const v: [MapPoint, MapPoint] = [middle(a, b), middle(c, d)];
  const [along, across] = Math.abs(angleOf(u)) <= Math.abs(angleOf(v)) ? [u, v] : [v, u];
  return {
    at: middle(middle(a, b), middle(c, d)),
    angle: angleOf(along),
    w: length(along),
    h: length(across),
  };
}

/** 半角はおよそ0.58文字分の幅 */
export const textWidth = (text: string) =>
  [...text].reduce((sum, char) => sum + (/[ -~]/.test(char) ? 0.58 : 1), 0);

/** 「27・28・29」のような長い番号は、いちばん大きな字で入る行数に分ける */
export function fitLabel(label: string, w: number, h: number): { size: number; lines: string[] } {
  const parts = label.split('・');
  let best = { size: 0, lines: [label] };
  for (let rows = 1; rows <= parts.length; rows++) {
    const perRow = Math.ceil(parts.length / rows);
    const lines: string[] = [];
    for (let i = 0; i < parts.length; i += perRow) lines.push(parts.slice(i, i + perRow).join('・'));
    const size = Math.min(
      (h * 0.8) / lines.length / 1.05,
      h * 0.62,
      (w * 0.9) / Math.max(...lines.map(textWidth))
    );
    if (size > best.size) best = { size, lines };
  }
  return best;
}

const centerOf = (quad: MapPoint[]): MapPoint => [
  quad.reduce((sum, [x]) => sum + x, 0) / quad.length,
  quad.reduce((sum, [, y]) => sum + y, 0) / quad.length,
];

const between = (a: MapPoint, b: MapPoint, t: number): MapPoint => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** 番号を読む向きの横（右）と縦（下） */
function directionsOf(quad: MapPoint[]): { right: MapPoint; down: MapPoint } {
  const angle = (labelBox(quad).angle * Math.PI) / 180;
  return {
    right: [Math.cos(angle), Math.sin(angle)],
    down: [-Math.sin(angle), Math.cos(angle)],
  };
}

const along = ([x, y]: MapPoint, [dx, dy]: MapPoint) => x * dx + y * dy;

export const moveQuad = (quad: MapPoint[], dx: number, dy: number): MapPoint[] =>
  quad.map(([x, y]) => [x + dx, y + dy]);

export function turnQuad(quad: MapPoint[], degrees: number): MapPoint[] {
  const [cx, cy] = centerOf(quad);
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return quad.map(([x, y]) => [
    cx + (x - cx) * cos - (y - cy) * sin,
    cy + (x - cx) * sin + (y - cy) * cos,
  ]);
}

/** 真ん中と向きはそのままで、横と縦の長さを何倍かにする */
export function resizeQuad(
  quad: MapPoint[],
  widthRatio: number,
  heightRatio: number
): MapPoint[] {
  const center = centerOf(quad);
  const { right, down } = directionsOf(quad);
  return quad.map(([x, y]) => {
    const offset: MapPoint = [x - center[0], y - center[1]];
    const w = along(offset, right) * widthRatio;
    const h = along(offset, down) * heightRatio;
    return [center[0] + right[0] * w + down[0] * h, center[1] + right[1] * w + down[1] * h];
  });
}

/** 同じ幅に分ける。width は左から右へ、height は上から下へ並ぶ */
export function splitQuad(
  quad: MapPoint[],
  count: number,
  axis: 'width' | 'height'
): MapPoint[][] {
  const [a, b, c, d] = quad as [MapPoint, MapPoint, MapPoint, MapPoint];
  const direction = directionsOf(quad)[axis === 'width' ? 'right' : 'down'];
  const reach = (from: MapPoint, to: MapPoint) => Math.abs(along(to, direction) - along(from, direction));
  // 分ける向きに沿っている2辺を、同じ割合で切る
  const isAlongAB = reach(a, b) + reach(d, c) >= reach(b, c) + reach(a, d);
  const parts = Array.from({ length: count }, (_, i): MapPoint[] => {
    const [from, to] = [i / count, (i + 1) / count];
    return isAlongAB
      ? [between(a, b, from), between(a, b, to), between(d, c, to), between(d, c, from)]
      : [between(a, d, from), between(b, c, from), between(b, c, to), between(a, d, to)];
  });
  return parts.sort((p, q) => along(centerOf(p), direction) - along(centerOf(q), direction));
}

/** これより浅い重なり（枠の幅に対する割合）は、描いた線のずれとみなす */
const SHALLOW = 0.15;

/** 2つの枠が重なっているか。辺が触れるだけ・少しかかるだけなら重なりとしない */
export function overlaps(a: MapPoint[], b: MapPoint[]): boolean {
  // どれか1つの向きから見て離れていれば、重なっていない
  return [a, b].every((quad) =>
    quad.every(([x, y], i) => {
      const [nextX, nextY] = quad[(i + 1) % quad.length]!;
      const length = Math.hypot(nextX - x, nextY - y);
      if (length === 0) return true;
      const direction: MapPoint = [(nextY - y) / length, (x - nextX) / length];
      const [placesA, placesB] = [a, b].map((points) => points.map((p) => along(p, direction)));
      const [minA, maxA] = [Math.min(...placesA!), Math.max(...placesA!)];
      const [minB, maxB] = [Math.min(...placesB!), Math.max(...placesB!)];
      const depth = Math.min(maxA - minB, maxB - minA);
      return depth > SHALLOW * Math.min(maxA - minA, maxB - minB);
    })
  );
}

/** 隣に同じ形の枠を写す。番号を読む向きの右・左・下・上の順で、空いている所を選ぶ */
export function besideQuad(quad: MapPoint[], others: MapPoint[][] = []): MapPoint[] {
  const { right, down } = directionsOf(quad);
  const copyTo = (direction: MapPoint, sign: 1 | -1) => {
    const places = quad.map((point) => along(point, direction));
    const length = (Math.max(...places) - Math.min(...places)) * sign;
    return moveQuad(quad, direction[0] * length, direction[1] * length);
  };
  const spots = [copyTo(right, 1), copyTo(right, -1), copyTo(down, 1), copyTo(down, -1)];
  return spots.find((spot) => !others.some((other) => overlaps(spot, other))) ?? spots[0]!;
}
