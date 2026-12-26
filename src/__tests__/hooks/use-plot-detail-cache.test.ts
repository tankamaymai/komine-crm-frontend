/**
 * 区画の内容の記憶（2分間）が、保存のあとに古いまま残らないことの確認。
 *
 * 記憶を消し忘れると、「更新しました」と出たあとの詳細画面に直す前の内容が出て、
 * 保存されていないように見える。続けて編集すると、古い内容で上書きする恐れもある。
 */

import { renderHook, waitFor } from '@testing-library/react';
import { usePlotDetail } from '@/hooks/usePlots';
import { apiDelete, apiPost } from '@/lib/api/client';
import { updatePlot } from '@/lib/api/plots';

const reply = (data: unknown, ok = true) => ({
  ok,
  status: ok ? 200 : 500,
  text: async () => JSON.stringify(ok ? { success: true, data } : { success: false }),
});

describe('usePlotDetail: 保存したあとに開き直すと、新しい内容が出る', () => {
  const originalFetch = global.fetch;
  /** 裏側に保存されている内容 */
  let savedNotes: string;
  let fetchMock: jest.Mock;
  let plotId: string;
  let testCount = 0;

  beforeEach(() => {
    savedNotes = '直す前';
    // 記憶はテストをまたいで残るので、区画を毎回変える
    plotId = `plot-${++testCount}`;
    fetchMock = jest.fn(async (_url: string, init: RequestInit) => {
      if (init.method === 'GET') return reply({ id: plotId, contractNotes: savedNotes });
      savedNotes = '直した後';
      return reply({});
    });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const openDetail = async () => {
    const { result, unmount } = renderHook(() => usePlotDetail(plotId));
    await waitFor(() => expect(result.current.plot).not.toBeNull());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const notes = result.current.plot?.contractNotes;
    unmount();
    return notes;
  };

  it('何も保存していなければ、2分以内は取り直さない', async () => {
    await openDetail();
    await openDetail();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['区画の更新', () => updatePlot(plotId, {})],
    ['ほかの区画の更新（契約者を共有していることがある）', () => updatePlot('other-plot', {})],
    ['解約や入金など', () => apiPost(`/plots/${plotId}/terminate`, {})],
    ['削除', () => apiDelete('/collective-burials/cb-1')],
  ])('%s', async (_name, save) => {
    expect(await openDetail()).toBe('直す前');
    await save();
    expect(await openDetail()).toBe('直した後');
  });

  it('保存の返事が失敗でも、保存されている場合があるので取り直す', async () => {
    expect(await openDetail()).toBe('直す前');
    fetchMock.mockImplementationOnce(async () => {
      savedNotes = '直した後';
      return reply(null, false);
    });
    await updatePlot(plotId, {});
    expect(await openDetail()).toBe('直した後');
  });

  it('保存の前に頼んだ内容が、保存のあとに届いても、記憶に残さない', async () => {
    let deliver = () => {};
    fetchMock.mockImplementationOnce(async () => {
      const old = reply({ id: plotId, contractNotes: savedNotes });
      await new Promise<void>((resolve) => { deliver = resolve; });
      return old;
    });
    const { result, unmount } = renderHook(() => usePlotDetail(plotId));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await updatePlot(plotId, {});
    deliver();
    await waitFor(() => expect(result.current.plot).not.toBeNull());
    unmount();
    expect(await openDetail()).toBe('直した後');
  });
});
