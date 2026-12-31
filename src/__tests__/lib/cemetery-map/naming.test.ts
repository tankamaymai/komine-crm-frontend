import { areaText, canPrintGuide, plotNumberText } from '@/lib/cemetery-map/naming';
import { sampleLocation } from '@/lib/cemetery-map/sample';

describe('お墓の呼び方', () => {
  it('見せている番号を使い、取り込み用の番号は見せない', () => {
    expect(plotNumberText({ displayNumber: '72', plotNumber: 'legacy-1' })).toBe('72番');
    expect(plotNumberText({ displayNumber: null, plotNumber: '12' })).toBe('12番');
    expect(plotNumberText({ displayNumber: null, plotNumber: 'legacy-1' })).toBe('番号なし');
  });

  it('記号や数字だけの区名には「区」を付ける', () => {
    expect(areaText('3')).toBe('3区');
    expect(areaText('A')).toBe('A区');
    expect(areaText('るり庵')).toBe('るり庵');
    expect(areaText('A区')).toBe('A区');
  });
});

describe('案内の紙を印刷できるか', () => {
  const placed = sampleLocation('sample-contract-1')!;

  it('場所が決まっている契約中と予約だけ印刷できる', () => {
    expect(canPrintGuide(placed)).toBe(true);
    expect(canPrintGuide({ ...placed, status: 'reserved' })).toBe(true);
    expect(canPrintGuide({ ...placed, status: 'vacant' })).toBe(false);
    expect(canPrintGuide({ ...placed, state: 'unplaced' })).toBe(false);
    expect(canPrintGuide({ ...placed, state: 'terminated' })).toBe(false);
  });
});
