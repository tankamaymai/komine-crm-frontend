import { act, renderHook, waitFor } from '@testing-library/react';
import { useCemeteryMap, STATUS_REFRESH_MS } from '@/hooks/useCemeteryMap';
import { SAMPLE_CEMETERY_MAP, SAMPLE_CEMETERY_STATUSES } from '@/lib/cemetery-map/sample';

const reply = (data: unknown, ok = true) => ({
  ok,
  status: ok ? 200 : 500,
  text: async () =>
    JSON.stringify(ok ? { success: true, data } : { success: false, error: { code: 'X', message: 'だめ' } }),
});

describe('useCemeteryMap', () => {
  const originalFetch = global.fetch;
  let map: unknown;
  let statuses: Record<string, string>;
  let mapOk: boolean;
  let statusOk: boolean;
  let calls: { map: number; status: number };

  beforeEach(() => {
    map = SAMPLE_CEMETERY_MAP;
    statuses = { ...SAMPLE_CEMETERY_STATUSES };
    mapOk = true;
    statusOk = true;
    calls = { map: 0, status: 0 };
    global.fetch = jest.fn(async (url: string) => {
      if (String(url).endsWith('/cemetery-map/status')) {
        calls.status += 1;
        return reply({ statuses }, statusOk);
      }
      calls.map += 1;
      return reply({ map }, mapOk);
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  const open = async () => {
    const view = renderHook(() => useCemeteryMap());
    await waitFor(() => expect(view.result.current.isLoading).toBe(false));
    return view;
  };

  it('地図と状態を読む', async () => {
    const { result } = await open();
    await waitFor(() => expect(result.current.statuses).toEqual(statuses));
    expect(result.current.map?.name).toBe('見本の霊園');
    expect(result.current.error).toBeNull();
  });

  it('地図がまだ入っていない時は、エラーにせず空で返す', async () => {
    map = null;
    const { result } = await open();
    expect(result.current.map).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('地図を読めない時は理由を出し、もう一度読める', async () => {
    mapOk = false;
    const { result } = await open();
    expect(result.current.error).toBe('地図を読み込めませんでした');

    mapOk = true;
    await act(async () => result.current.reload());
    expect(result.current.error).toBeNull();
    expect(result.current.map).not.toBeNull();
  });

  it('状態だけ読めなくなったら、前の状態を残さない', async () => {
    const { result } = await open();
    await waitFor(() => expect(result.current.statuses).not.toBeNull());

    statusOk = false;
    await act(async () => result.current.refreshStatuses());
    expect(result.current.statuses).toBeNull();
    expect(result.current.statusError).toBe('契約の状態を読み込めません');
    expect(result.current.map).not.toBeNull();

    statusOk = true;
    await act(async () => result.current.refreshStatuses());
    expect(result.current.statuses).toEqual(statuses);
    expect(result.current.statusError).toBeNull();
  });

  it('状態が同じなら同じものを返す（地図を描き直さないため）', async () => {
    const { result } = await open();
    await waitFor(() => expect(result.current.statuses).not.toBeNull());
    const before = result.current.statuses;
    await act(async () => result.current.refreshStatuses());
    expect(result.current.statuses).toBe(before);

    statuses['sample-1'] = 'vacant';
    await act(async () => result.current.refreshStatuses());
    expect(result.current.statuses?.['sample-1']).toBe('vacant');
  });

  it('60秒ごとと、画面に戻った時に、状態だけ読み直す', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    const { result, unmount } = await open();
    await waitFor(() => expect(result.current.statuses).not.toBeNull());
    const first = calls.status;

    await act(async () => jest.advanceTimersByTime(STATUS_REFRESH_MS));
    expect(calls.status).toBe(first + 1);

    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(calls.status).toBe(first + 2);
    expect(calls.map).toBe(1);

    unmount();
    await act(async () => jest.advanceTimersByTime(STATUS_REFRESH_MS * 2));
    expect(calls.status).toBe(first + 2);
  });

  it('後から始めた読み込みの結果を、先に始めた遅い返事で上書きしない', async () => {
    const { result } = await open();
    await waitFor(() => expect(result.current.statuses).not.toBeNull());

    let finishSlow: () => void = () => {};
    const slow = new Promise<void>((resolve) => (finishSlow = resolve));
    const fast = global.fetch;
    global.fetch = jest.fn(async () => {
      await slow;
      return reply({ statuses: { 'sample-1': 'contracted' } });
    }) as unknown as typeof fetch;
    const old = result.current.refreshStatuses();

    global.fetch = fast;
    statuses['sample-1'] = 'vacant';
    await act(async () => result.current.refreshStatuses());
    await act(async () => {
      finishSlow();
      await old;
    });
    expect(result.current.statuses?.['sample-1']).toBe('vacant');
  });

  it('直した後の読み直しでは、地図を出したまま新しい形に替える', async () => {
    const { result } = await open();
    await waitFor(() => expect(result.current.statuses).not.toBeNull());
    const seen: boolean[] = [];

    map = { ...SAMPLE_CEMETERY_MAP, frames: SAMPLE_CEMETERY_MAP.frames.slice(1) };
    statuses['sample-2'] = 'vacant';
    await act(async () => {
      const refreshing = result.current.refreshMap();
      seen.push(result.current.isLoading, result.current.map === null);
      await refreshing;
    });
    expect(seen).toEqual([false, false]);
    expect(result.current.map?.frames).toHaveLength(SAMPLE_CEMETERY_MAP.frames.length - 1);
    expect(result.current.statuses?.['sample-2']).toBe('vacant');
  });

  it('直した後の読み直しに失敗しても、今の地図は消さない', async () => {
    const { result } = await open();
    mapOk = false;
    await act(async () => result.current.refreshMap());
    expect(result.current.map?.name).toBe('見本の霊園');
    expect(result.current.error).toBeNull();
  });
});
