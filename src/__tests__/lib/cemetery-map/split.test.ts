import { sampleFrameDetail } from '@/lib/cemetery-map/sample';
import { longerSide, suggestSplit } from '@/lib/cemetery-map/split';
import type { CemeteryFrameDetail } from '@/lib/cemetery-map/types';

const both = sampleFrameDetail('sample-4')!; // 4・5。区画は4番と5番
const withNumbers = (label: string | null, ...numbers: string[]): CemeteryFrameDetail => ({
  ...both,
  label,
  plots: numbers.map((number) => ({
    ...both.plots[0]!,
    id: `plot-${number}`,
    plotNumber: number,
    displayNumber: number,
  })),
});

describe('枠を分ける時の、番号と区画の最初の割り当て', () => {
  it('枠の番号が分ける数と同じだけ並んでいれば、一つずつ入れる', () => {
    expect(suggestSplit(both, 2)).toEqual({
      labels: ['4', '5'],
      partOf: { 'sample-plot-4': 0, 'sample-plot-5': 1 },
    });
  });

  it('2つ目から省かれた区の文字を補う', () => {
    expect(suggestSplit(withNumbers('A-6・7', 'A-6', 'A-7'), 2)).toEqual({
      labels: ['A-6', 'A-7'],
      partOf: { 'plot-A-6': 0, 'plot-A-7': 1 },
    });
  });

  it('枠の番号では分けられない時は、つながっている区画の番号を小さい順に使う', () => {
    expect(suggestSplit(withNumbers('10', '10', '9'), 2)).toEqual({
      labels: ['9', '10'],
      partOf: { 'plot-9': 0, 'plot-10': 1 },
    });
  });

  it('決められない時は、今の番号を1つめに残して、あとは空にする', () => {
    expect(suggestSplit(withNumbers('72', '72'), 3)).toEqual({
      labels: ['72', '', ''],
      partOf: { 'plot-72': 0 },
    });
  });

  it('番号の合う枠が無い区画は、行き先を決めない', () => {
    expect(suggestSplit(withNumbers('4・5', '4・5'), 2).partOf).toEqual({ 'plot-4・5': null });
  });

  it('取り込み用の番号は、枠の番号に使わない', () => {
    expect(suggestSplit(withNumbers(null, 'legacy-1', 'legacy-2'), 2)).toEqual({
      labels: ['', ''],
      partOf: { 'plot-legacy-1': null, 'plot-legacy-2': null },
    });
  });
});

it('長い辺を分ける向きにする', () => {
  expect(longerSide([[0, 0], [20, 0], [20, 10], [0, 10]])).toBe('width');
  expect(longerSide([[0, 0], [10, 0], [10, 20], [0, 20]])).toBe('height');
});
