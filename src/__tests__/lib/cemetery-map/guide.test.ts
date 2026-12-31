import { aroundView, fitBox, fitText, guidePlotMap, pointerTo } from '@/lib/cemetery-map/guide';
import type { PlotMapDefinition, PlotMapOverlayPlot } from '@/lib/plot-maps/types';

describe('fitBox', () => {
  it('縦横比を保って枠の真ん中に収める', () => {
    expect(fitBox([0, 0, 200, 100], { x: 10, y: 20, w: 100, h: 100 })).toEqual({
      x: 10,
      y: 45,
      w: 100,
      h: 50,
      scale: 0.5,
    });
  });
});

describe('aroundView', () => {
  it('お墓を真ん中にして、紙の枠と同じ縦横比で切り取る', () => {
    const [x1, y1, x2, y2] = aroundView([100, 100, 110, 114], 2);
    expect([(x1 + x2) / 2, (y1 + y2) / 2]).toEqual([105, 107]);
    expect((x2 - x1) / (y2 - y1)).toBeCloseTo(2);
    expect(x2 - x1).toBe(140);
  });

  it('大きな建物や離れた枠も、はみ出さずに入る', () => {
    const [x1, y1, x2, y2] = aroundView([0, 0, 50, 200], 2);
    expect(y1).toBeLessThan(0);
    expect(y2).toBeGreaterThan(200);
    expect(x2 - x1).toBeGreaterThan(400);
  });
});

describe('fitText', () => {
  it('短い文は決めた大きさのまま、長い文は幅に入るまで縮める', () => {
    expect(fitText('第2期 3区 72番', 190, 6)).toBe(6);
    const long = 'あ'.repeat(80);
    expect(fitText(long, 190, 6) * 80).toBeLessThanOrEqual(190);
  });
});

describe('pointerTo', () => {
  const area = { x: 10, y: 36, w: 190, h: 135 };
  it.each([
    ['真ん中', 105, 100],
    ['上の端', 105, 37],
    ['下の端', 105, 170],
    ['左の端', 11, 100],
    ['右の端', 199, 100],
    ['左上の角', 11, 37],
    ['右下の角', 199, 170],
  ])('%sのお墓でも、矢印の全部が地図の枠の中に入る', (_name, x, y) => {
    const points = pointerTo({ x, y }, 1, area);
    for (const [px, py] of points) {
      expect(px).toBeGreaterThanOrEqual(area.x);
      expect(px).toBeLessThanOrEqual(area.x + area.w);
      expect(py).toBeGreaterThanOrEqual(area.y);
      expect(py).toBeLessThanOrEqual(area.y + area.h);
    }
  });

  const tail = (points: ReturnType<typeof pointerTo>) => points[3]!;

  it('ふだんは上から指す', () => {
    expect(tail(pointerTo({ x: 105, y: 100 }, 1, area))[1]).toBeLessThan(100);
  });

  it('上に番号や名前がある時は、隠さない向きから指す', () => {
    const above = [{ x: 105, y: 92 }];
    expect(tail(pointerTo({ x: 105, y: 100 }, 1, area, above))[1]).toBeGreaterThan(100);
  });

  it('どの向きにもある時は、隠すものが一番少ない向きから指す', () => {
    const around = [-14, -7, 7, 14].flatMap((d) => [
      { x: 105, y: 100 + d },
      { x: 105 + d, y: 100 },
      { x: 105 + d * 0.7, y: 100 + d * 0.7 },
      { x: 105 + d * 0.7, y: 100 - d * 0.7 },
    ]);
    const [x, y] = tail(pointerTo({ x: 105, y: 100 }, 1, area, around.filter((p) => p.x >= 100)));
    expect(x).toBeLessThan(105);
    expect(y).toBeCloseTo(100, -1);
  });
});

describe('guidePlotMap', () => {
  const definition: PlotMapDefinition = {
    id: 'x',
    period: '第2期',
    title: '見本堂',
    sectionKeys: ['見本堂'],
    columns: 3,
    rows: 1,
    cells: [
      { row: 0, col: 0, plotLabel: '1' },
      { row: 0, col: 1, plotLabel: '2' },
    ],
  };
  const plot = (id: string, number: string): PlotMapOverlayPlot => ({
    id,
    plotNumber: number,
    displayNumber: number,
    areaName: '見本堂',
    areaSqm: 1,
    overlayStatus: 'contracted',
    contractorName: '架空 太郎',
    reservationDate: null,
    contractPlotId: null,
  });
  const data = { plots: [plot('a', '1'), plot('b', '2')], positions: [] };

  it('案内する区画のマスだけに印を付け、名前と状態は渡さない', () => {
    const result = guidePlotMap(definition, data, 'b');
    expect(result).toEqual({
      title: '見本堂',
      columns: 3,
      rows: 1,
      cells: [
        { row: 0, col: 0, label: '1', isTarget: false },
        { row: 0, col: 1, label: '2', isTarget: true },
      ],
    });
  });

  it('動かして保存したマスは、動かした先に出す', () => {
    const moved = { originRow: 0, originCol: 1, plotLabel: '2', row: 0, col: 2 };
    const result = guidePlotMap(definition, { ...data, positions: [moved] }, 'b');
    expect(result?.cells.find((cell) => cell.isTarget)?.col).toBe(2);
  });

  it('区画図の中に見つからない時は、使わない', () => {
    expect(guidePlotMap(definition, data, 'c')).toBeNull();
  });
});
