import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { CemeteryMapSearch } from '@/components/cemetery-map/CemeteryMapSearch';
import * as api from '@/lib/api/cemetery-map';
import type { CemeteryMapCandidate, CemeterySearchResult } from '@/lib/cemetery-map/types';

jest.mock('@/lib/api/cemetery-map');
const search = jest.mocked(api.searchCemeteryMap);

const candidate = (over: Partial<CemeteryMapCandidate> = {}): CemeteryMapCandidate => ({
  contractPlotId: 'c-1',
  contractorName: '見本 花子',
  buriedNames: ['見本 太郎'],
  period: '第2期',
  areaName: '3',
  plotNumber: 'legacy-9',
  displayNumber: '72',
  status: 'contracted',
  ...over,
});
const found = (items: CemeteryMapCandidate[], total = items.length, page = 1) => ({
  success: true as const,
  data: { items, total, page, pageSize: 8 } satisfies CemeterySearchResult,
});

beforeEach(() => search.mockReset());

const box = () => screen.getByRole('searchbox', { name: '名前・故人名・電話・区画番号で探す' });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const submit = async () => {
  await act(async () => {
    fireEvent.submit(screen.getByRole('search'));
  });
};
const setup = () => {
  const onPick = jest.fn();
  render(<CemeteryMapSearch onPick={onPick} />);
  return onPick;
};

describe('CemeteryMapSearch', () => {
  it('1件だけでも自動では決めず、人が選んだものを渡す', async () => {
    search.mockResolvedValue(found([candidate()]));
    const onPick = setup();
    type('花子');
    await submit();
    expect(onPick).not.toHaveBeenCalled();
    const row = screen.getByRole('button', { name: /見本 花子/ });
    expect(row).toHaveTextContent('故人 見本 太郎');
    expect(row).toHaveTextContent('第2期 3区 72番');
    fireEvent.click(row);
    expect(onPick).toHaveBeenCalledWith('c-1');
    expect(screen.queryByRole('button', { name: /見本 花子/ })).toBeNull();
  });

  it('全角の数字は半角にし、前後の空白を取って探す', async () => {
    search.mockResolvedValue(found([]));
    setup();
    type('　７２ ');
    await submit();
    expect(search).toHaveBeenCalledWith('72', 1);
  });

  it('空のままでは探さない', async () => {
    setup();
    type('　');
    await submit();
    expect(search).not.toHaveBeenCalled();
  });

  it('予約の人は、契約中と見分けられる', async () => {
    search.mockResolvedValue(found([candidate({ status: 'reserved' })]));
    setup();
    type('花子');
    await submit();
    expect(screen.getByRole('button', { name: /見本 花子/ })).toHaveTextContent('予約');
  });

  it('見つからない時は、次に試すことを伝える', async () => {
    search.mockResolvedValue(found([]));
    setup();
    type('いない');
    await submit();
    expect(screen.getByRole('status')).toHaveTextContent('契約中・予約のお墓が見つかりません');
  });

  it('探せなかった時は、見つからない時と区別して伝える', async () => {
    search.mockRejectedValue(new Error('通信'));
    setup();
    type('花子');
    await submit();
    expect(screen.getByRole('alert')).toHaveTextContent('探せませんでした');
  });

  it('遅れて届いた前の結果で、新しい結果を上書きしない', async () => {
    let finishOld!: (value: ReturnType<typeof found>) => void;
    search.mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)));
    search.mockResolvedValueOnce(found([candidate({ contractorName: '見本 新しい' })]));
    setup();
    type('古い');
    await submit();
    type('新しい');
    await submit();
    await act(async () => finishOld(found([candidate({ contractorName: '見本 古い' })])));
    expect(screen.getByText(/見本 新しい/)).toBeInTheDocument();
    expect(screen.queryByText(/見本 古い/)).toBeNull();
  });

  it('多い時は8件ずつめくれる', async () => {
    search.mockResolvedValueOnce(found([candidate()], 9));
    search.mockResolvedValueOnce(found([candidate({ contractorName: '見本 九人目' })], 9, 2));
    setup();
    type('見本');
    await submit();
    expect(screen.getByText('9件')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '前へ' })).toBeDisabled();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '次へ' }));
    });
    expect(search).toHaveBeenLastCalledWith('見本', 2);
    expect(within(screen.getByRole('list')).getByText(/九人目/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '次へ' })).toBeDisabled();
  });

  it('Escape で候補を閉じる', async () => {
    search.mockResolvedValue(found([candidate()]));
    setup();
    type('花子');
    await submit();
    fireEvent.keyDown(box(), { key: 'Escape' });
    expect(screen.queryByRole('list')).toBeNull();
  });
});
