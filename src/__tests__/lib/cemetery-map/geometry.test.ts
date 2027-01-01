import {
  besideQuad,
  boundsOf,
  clampView,
  contentBounds,
  fitLabel,
  fitView,
  isInView,
  labelBox,
  moveQuad,
  overlaps,
  panBy,
  resizeQuad,
  splitQuad,
  turnQuad,
  unionBounds,
  viewBoxOf,
  viewOf,
  zoomAt,
  MAX_SCALE,
} from '@/lib/cemetery-map/geometry';
import { SAMPLE_CEMETERY_MAP } from '@/lib/cemetery-map/sample';
import type { MapPoint } from '@/lib/cemetery-map/types';

const size = { width: 800, height: 600 };
const bounds = contentBounds(SAMPLE_CEMETERY_MAP);
/** 画面の点が、地図のどこを指しているか */
const mapPointAt = (view: { k: number; cx: number; cy: number }, x: number, y: number) => [
  view.cx + (x - size.width / 2) / view.k,
  view.cy + (y - size.height / 2) / view.k,
];

describe('地図の見える範囲', () => {
  it('全体表示では、描いたもの全部が画面に入る', () => {
    const view = fitView(bounds, size);
    const [x, y, w, h] = viewBoxOf(view, size).split(' ').map(Number) as [number, number, number, number];
    expect(x).toBeLessThanOrEqual(20);
    expect(y).toBeLessThanOrEqual(20);
    expect(x + w).toBeGreaterThanOrEqual(380);
    expect(y + h).toBeGreaterThanOrEqual(280);
  });

  it('描いたものが地図の用紙からはみ出していても、用紙の内側だけを全体とする', () => {
    const map = {
      ...SAMPLE_CEMETERY_MAP,
      base: {
        ...SAMPLE_CEMETERY_MAP.base,
        shapes: [{ kind: 'forest' as const, points: [[-500, -500], [900, 900]] as MapPoint[] }],
      },
    };
    expect(contentBounds(map)).toEqual([0, 0, 400, 300]);
  });

  it('指した所を中心に拡大する', () => {
    const view = viewOf([120, 90, 220, 160], size);
    const before = mapPointAt(view, 500, 250);
    const after = mapPointAt(zoomAt(view, 1.5, { x: 500, y: 250 }, bounds, size), 500, 250);
    expect(after[0]).toBeCloseTo(before[0]!);
    expect(after[1]).toBeCloseTo(before[1]!);
  });

  it('全体表示より小さくならず、決めた倍率より大きくならない', () => {
    const whole = fitView(bounds, size);
    expect(zoomAt(whole, 0.01, { x: 0, y: 0 }, bounds, size).k).toBeCloseTo(whole.k);
    expect(zoomAt(whole, 1e6, { x: 0, y: 0 }, bounds, size).k).toBe(MAX_SCALE);
  });

  it('つかんで動かしても、地図が画面の外へ消えない', () => {
    const view = clampView(panBy(fitView(bounds, size), 1e5, 1e5), bounds, size);
    expect(view.cx).toBeGreaterThanOrEqual(bounds[0]);
    expect(view.cy).toBeGreaterThanOrEqual(bounds[1]);
  });

  it('枠が画面の中にあるかを見分ける', () => {
    const view = viewOf([90, 90, 190, 165], size);
    expect(isInView([100, 100, 120, 114], view, size)).toBe(true);
    expect(isInView([300, 200, 320, 214], view, size)).toBe(false);
  });
});

describe('番号の置き方', () => {
  it('傾いた枠でも、上下が逆さにならない向きで置く', () => {
    // 180度回った枠（角の並びが右下から始まる）
    const corners: MapPoint[] = [[20, 10], [0, 10], [0, 0], [20, 0]];
    const box = labelBox(corners);
    expect(box.at).toEqual([10, 5]);
    expect(Math.abs(box.angle)).toBeLessThanOrEqual(90);
    expect(box.w).toBeCloseTo(20);
    expect(box.h).toBeCloseTo(10);
  });

  it('枠の幅に入る大きさにする', () => {
    const { size: font, lines } = fitLabel('1234', 10, 20);
    expect(lines).toEqual(['1234']);
    expect(font * 0.58 * 4).toBeLessThanOrEqual(10);
  });

  it('「・」でつながる長い番号は行に分け、番号を落とさない', () => {
    const { lines } = fitLabel('27・28・29・30', 10, 20);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('・')).toBe('27・28・29・30');
  });
});

describe('unionBounds', () => {
  it('すべてが入る範囲を返す', () => {
    expect(unionBounds([[10, 20, 30, 40], [0, 25, 12, 60]])).toEqual([0, 20, 30, 60]);
  });
});

describe('枠の形を変える', () => {
  const quad: MapPoint[] = [[100, 100], [120, 100], [120, 110], [100, 110]];
  const near = (points: MapPoint[]) => points.map((point) => point.map((value) => +value.toFixed(3) + 0));

  it('動かす', () => {
    expect(moveQuad(quad, 5, -3)).toEqual([[105, 97], [125, 97], [125, 107], [105, 107]]);
  });

  it('真ん中を動かさずに回す', () => {
    expect(near(turnQuad(quad, 90))).toEqual([[115, 95], [115, 115], [105, 115], [105, 95]]);
  });

  it('真ん中と向きを変えずに、横と縦の長さを変える', () => {
    expect(near(resizeQuad(quad, 2, 0.5))).toEqual([[90, 102.5], [130, 102.5], [130, 107.5], [90, 107.5]]);

    const before = labelBox(turnQuad(quad, 30));
    const after = labelBox(resizeQuad(turnQuad(quad, 30), 1.5, 1));
    expect(after.w).toBeCloseTo(before.w * 1.5);
    expect(after.h).toBeCloseTo(before.h);
    expect(after.angle).toBeCloseTo(before.angle);
    expect(after.at[0]).toBeCloseTo(before.at[0]);
  });

  it('横に並ぶように分けると左から、縦に並ぶように分けると上から順になる', () => {
    expect(splitQuad(quad, 2, 'width').map(near)).toEqual([
      [[100, 100], [110, 100], [110, 110], [100, 110]],
      [[110, 100], [120, 100], [120, 110], [110, 110]],
    ]);
    expect(splitQuad(quad, 2, 'height').map((part) => boundsOf(part))).toEqual([
      [100, 100, 120, 105],
      [100, 105, 120, 110],
    ]);
  });

  it('角の並び順がどこから始まっていても、分けた順は変わらない', () => {
    const turned = [...quad.slice(2), ...quad.slice(0, 2)];
    for (const axis of ['width', 'height'] as const) {
      expect(splitQuad(turned, 3, axis).map((part) => near([boundsOf(part).slice(0, 2) as MapPoint]))).toEqual(
        splitQuad(quad, 3, axis).map((part) => near([boundsOf(part).slice(0, 2) as MapPoint]))
      );
    }
  });

  it('同じ大きさの枠を、重ならないように隣へ写す', () => {
    expect(near(besideQuad(quad))).toEqual([[120, 100], [140, 100], [140, 110], [120, 110]]);
  });

  it('右隣がふさがっている時は、空いている隣へ写す', () => {
    const at = (dx: number, dy: number) => moveQuad(quad, dx, dy);
    expect(near(besideQuad(quad, [at(20, 0)]))).toEqual(near(at(-20, 0)));
    expect(near(besideQuad(quad, [at(20, 0), at(-20, 0)]))).toEqual(near(at(0, 10)));
    expect(near(besideQuad(quad, [at(20, 0), at(-20, 0), at(0, 10)]))).toEqual(near(at(0, -10)));
    // 全部ふさがっていれば右隣
    expect(
      near(besideQuad(quad, [at(20, 0), at(-20, 0), at(0, 10), at(0, -10)]))
    ).toEqual(near(at(20, 0)));
  });

  it('重なりを見分ける。辺が触れるだけ・少しかかるだけなら、重なりとしない', () => {
    expect(overlaps(quad, moveQuad(quad, 10, 0))).toBe(true);
    expect(overlaps(quad, quad)).toBe(true);
    expect(overlaps(quad, resizeQuad(quad, 0.2, 0.2))).toBe(true);
    expect(overlaps(quad, moveQuad(quad, 20, 0))).toBe(false);
    expect(overlaps(quad, moveQuad(quad, 19.5, 0))).toBe(false);
    expect(overlaps(quad, moveQuad(quad, 60, 60))).toBe(false);
    // 囲む四角は重なっていても、斜めの枠どうしが離れている
    const slanted: MapPoint[] = [[0, 0], [30, 30], [25, 35], [-5, 5]];
    expect(overlaps(slanted, moveQuad(slanted, 12, -12))).toBe(false);
  });
});
