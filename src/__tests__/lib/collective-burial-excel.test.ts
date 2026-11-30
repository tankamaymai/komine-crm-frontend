import type { CollectiveBurialListItem } from '@/lib/api/collective-burials';
import { calculateElapsedYears } from '@/lib/collective-burial-rules';
import { collectiveBurialSheetRows } from '@/lib/collective-burial-excel';

const today = new Date('2026-06-15T12:00:00Z');

function item(overrides: Partial<CollectiveBurialListItem> = {}): CollectiveBurialListItem {
  return {
    id: 'cb-1',
    contractPlotId: 'plot-1',
    plotNumber: 'legacy-1',
    displayNumber: '東-1',
    areaName: '第1期',
    contractDate: '2020-04-01',
    applicantName: '田中花子',
    applicantNameKana: 'タナカハナコ',
    burialCapacity: 8,
    currentBurialCount: 2,
    capacityReachedDate: null,
    validityPeriodYears: 13,
    billingScheduledDate: '2037-02-20',
    billingStatus: 'pending',
    billingAmount: null,
    notes: null,
    buriedPersons: [
      { id: 'bp-1', name: '最終', burialDate: '2018-06-15', isFinalBurial: true },
      { id: 'bp-2', name: 'あと', burialDate: '2020-06-15', isFinalBurial: false },
    ],
    createdAt: '2020-04-01T00:00:00Z',
    updatedAt: '2020-04-01T00:00:00Z',
    ...overrides,
  };
}

describe('合祀一覧のエクセル行', () => {
  it('画面と同じ列で、表示用の区画番号と確定した合祀年を出す', () => {
    const elapsed = calculateElapsedYears('2020-06-15', today);
    expect(collectiveBurialSheetRows([item()], today)).toEqual([[
      '田中花子',
      'タナカハナコ',
      '第1期',
      '東-1',
      '2020年',
      '2020/06/15',
      `${elapsed}年`,
      '2037年',
      8,
    ]]);
  });

  it('請求の日が無い合祀年は、最終納骨の日から見込んで * を付ける', () => {
    const row = collectiveBurialSheetRows([item({ billingScheduledDate: null })], today)[0];
    expect(row[7]).toBe('2031年*');
  });

  it('納骨日が無いときは経過年数を空欄にする', () => {
    const row = collectiveBurialSheetRows([
      item({ buriedPersons: [], billingScheduledDate: null, contractDate: '' }),
    ], today)[0];
    expect(row[5]).toBe('');
    expect(row[6]).toBe('');
    expect(row[7]).toBe('');
  });
});
