import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CemeteryMapView } from '@/components/cemetery-map/CemeteryMapView';
import * as api from '@/lib/api/cemetery-map';
import {
  SAMPLE_CEMETERY_MAP,
  SAMPLE_CEMETERY_STATUSES,
  SAMPLE_UNPLACED,
  sampleFrameDetail,
  sampleLocation,
  sampleSearch,
} from '@/lib/cemetery-map/sample';
import type { CemeteryFrameDetail, UnplacedPlot } from '@/lib/cemetery-map/types';
import { showWarning } from '@/lib/toast';

// この jsdom には PointerEvent がなく、ボタンや座標が届かない
class TestPointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? '';
  }
}
window.PointerEvent = TestPointerEvent as unknown as typeof PointerEvent;

jest.mock('@/lib/api/cemetery-map');
jest.mock('@/lib/toast');
const mocked = jest.mocked(api);
const UPDATED_AT = '2026-01-01T00:00:00.000Z';
const CHANGED =
  'ほかの人が先にこの場所を直しています。地図を読み直してから、もう一度お試しください';
const failed = { success: false as const, error: { code: 'X', message: '裏側の文' } };
const conflict = { success: false as const, error: { code: 'CONFLICT', message: CHANGED } };

beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState(null, '', '/plot-availability');
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({}),
  } as DOMRect);
  mocked.getCemeteryMap.mockResolvedValue({ success: true, data: { map: SAMPLE_CEMETERY_MAP } });
  mocked.getCemeteryMapStatuses.mockResolvedValue({ success: true, data: { statuses: SAMPLE_CEMETERY_STATUSES } });
  mocked.getCemeteryMapFrame.mockImplementation(async (id) => {
    const data = sampleFrameDetail(id);
    return data ? { success: true, data } : failed;
  });
  mocked.searchCemeteryMap.mockImplementation(async (query) => ({ success: true, data: sampleSearch(query) }));
  mocked.locateContractPlot.mockImplementation(async (id) => {
    const data = sampleLocation(id);
    return data ? { success: true, data } : failed;
  });
  mocked.getUnplacedPlots.mockResolvedValue({ success: true, data: { groups: SAMPLE_UNPLACED } });
  mocked.setFramePlots.mockImplementation(async (id) => ({ success: true, data: { frameIds: [id] } }));
  mocked.addFrame.mockResolvedValue({ success: true, data: { frameIds: ['sample-3'] } });
  mocked.splitFrame.mockResolvedValue({ success: true, data: { frameIds: ['sample-3'] } });
  mocked.undoFrame.mockResolvedValue({ success: true, data: { frameIds: [] } });
});
afterEach(() => jest.restoreAllMocks());

const setup = (props: Partial<React.ComponentProps<typeof CemeteryMapView>> = {}) =>
  render(
    <CemeteryMapView
      canRegister
      initialFrameId={null}
      initialLocateId={null}
      refreshKey={0}
      onShowSections={jest.fn()}
      {...props}
    />
  );

const mapArea = () => screen.findByRole('group', { name: /霊園の地図/ });
const press = async (id: string) => {
  const frame = (await mapArea()).querySelector(`[data-frame-id="${id}"]`) as Element;
  const point = { clientX: 300, clientY: 200, pointerId: 1, pointerType: 'mouse', button: 0 };
  fireEvent.pointerDown(frame, point);
  fireEvent.pointerUp(frame, point);
};
const panel = async (name: string) => within(await screen.findByRole('complementary', { name }));
const button = (name: string | RegExp) => screen.findByRole('button', { name });
/** 枠の内容を読み終えるまで押せないボタンは、押せるようになるのを待つ */
const click = async (name: string | RegExp) => {
  await waitFor(() => expect(screen.getByRole('button', { name })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name }));
};
const viewBox = async () => (await mapArea()).querySelector('svg')?.getAttribute('viewBox');

const openList = async () => {
  await click('場所が未登録の区画');
  return panel('場所が未登録の区画');
};
/** 一覧から7番を選ぶ */
const startPlacing = async () => {
  await openList();
  await click(/見本区/);
  await click(/7番/);
  return panel('場所を決める');
};

describe('場所が未登録の区画の一覧', () => {
  it('区ごとの件数を出し、区を押すと中の区画が出る', async () => {
    setup();
    const list = await openList();
    expect(await list.findByRole('button', { name: /見本区.*1件/ })).toBeInTheDocument();
    expect(list.getByRole('button', { name: /見本の外.*1件/ })).toBeInTheDocument();
    expect(list.queryByText('7番')).toBeNull();
    await click(/見本区/);
    expect(list.getByText('7番')).toBeInTheDocument();
    expect(list.getByText('見本 二郎 様')).toBeInTheDocument();
  });

  it('空き区画は、頼んだ時だけ出す', async () => {
    setup();
    const list = await openList();
    await click(/見本区/);
    expect(list.queryByText('9番')).toBeNull();
    fireEvent.click(list.getByRole('checkbox', { name: '空き区画も出す（1件）' }));
    expect(list.getByText('9番')).toBeInTheDocument();
    expect(list.getByRole('button', { name: /見本区.*2件/ })).toBeInTheDocument();
  });

  it('読めなかった時は、もう一度読める', async () => {
    mocked.getUnplacedPlots.mockResolvedValueOnce(failed);
    setup();
    const list = await openList();
    expect(await list.findByText('一覧を読み込めませんでした')).toBeInTheDocument();
    fireEvent.click(list.getByRole('button', { name: 'もう一度' }));
    expect(await list.findByRole('button', { name: /見本区/ })).toBeInTheDocument();
  });

  it('見るだけの人には一覧だけを見せ、場所を決める操作は出さない', async () => {
    setup({ canRegister: false });
    const list = await openList();
    await click(/見本区/);
    expect(list.getByText('7番')).toBeInTheDocument();
    expect(list.queryByRole('button', { name: /7番/ })).toBeNull();
  });
});

describe('場所を決める', () => {
  it('区画を選んで枠を押すと保存し、地図を読み直して一覧に戻る', async () => {
    setup();
    await startPlacing();
    await press('sample-6');
    await click('ここに決める');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith('sample-6', {
        updatedAt: UPDATED_AT,
        physicalPlotIds: ['sample-plot-7'],
      })
    );
    await panel('場所が未登録の区画');
    expect(mocked.getCemeteryMap).toHaveBeenCalledTimes(2);
    expect(mocked.getUnplacedPlots).toHaveBeenCalledTimes(2);
  });

  it('枠に区画がある時は、いっしょにつなぐか入れ替えるかを選ぶ', async () => {
    setup();
    await startPlacing();
    await press('sample-1');
    await button('いっしょにつなぐ');
    expect(screen.queryByRole('button', { name: 'ここに決める' })).toBeNull();
    await click('いっしょにつなぐ');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith(
        'sample-1',
        expect.objectContaining({ physicalPlotIds: ['sample-plot-1', 'sample-plot-7'] })
      )
    );
  });

  it('入れ替える時は、今の区画を外す', async () => {
    setup();
    await startPlacing();
    await press('sample-1');
    await click('入れ替える');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith(
        'sample-1',
        expect.objectContaining({ physicalPlotIds: ['sample-plot-7'] })
      )
    );
  });

  it('候補の枠を地図に示し、押すとその枠へ寄る', async () => {
    setup();
    const side = await startPlacing();
    expect((await mapArea()).querySelectorAll('[data-candidate-frame]')).toHaveLength(2);
    const before = await viewBox();
    fireEvent.click(side.getByRole('button', { name: '6番の枠' }));
    expect(await viewBox()).not.toBe(before);
    expect(await button('ここに決める')).toBeEnabled();
  });

  it('ほかの人が先に直していたら、読み直してやり直せる', async () => {
    mocked.setFramePlots.mockResolvedValueOnce(conflict);
    setup();
    await startPlacing();
    await press('sample-6');
    await click('ここに決める');
    expect(await screen.findByText(CHANGED)).toBeInTheDocument();
    const readings = mocked.getCemeteryMapFrame.mock.calls.length;
    await click('地図を読み直す');
    await waitFor(() => expect(screen.queryByText(CHANGED)).toBeNull());
    expect(mocked.getCemeteryMap).toHaveBeenCalledTimes(2);
    expect(mocked.getCemeteryMapFrame.mock.calls.length).toBeGreaterThan(readings);
    expect(await button('ここに決める')).toBeEnabled();
  });

  it('探したお墓の場所が未登録なら、その欄から決められ、決めた後は案内の欄に戻る', async () => {
    setup({ initialLocateId: 'sample-contract-7' });
    const grave = await panel('ご案内するお墓');
    fireEvent.click(await grave.findByRole('button', { name: '場所を決める' }));
    await panel('場所を決める');
    await press('sample-6');
    await click('ここに決める');
    await panel('ご案内するお墓');
    await waitFor(() => expect(mocked.locateContractPlot).toHaveBeenCalledTimes(2));
  });

  it('見るだけの人には、探したお墓の欄にも決める操作を出さない', async () => {
    setup({ initialLocateId: 'sample-contract-7', canRegister: false });
    const grave = await panel('ご案内するお墓');
    expect(await grave.findByText(/場所が未登録です/)).toBeInTheDocument();
    expect(grave.queryByRole('button', { name: '場所を決める' })).toBeNull();
  });

  it('登録したばかりの区画から始められる', async () => {
    const onPlaceStarted = jest.fn();
    setup({ placePlotId: 'sample-plot-9', onPlaceStarted });
    const side = await panel('場所を決める');
    expect(side.getByRole('heading', { name: '9番' })).toBeInTheDocument();
    expect(onPlaceStarted).toHaveBeenCalledTimes(1);
  });

  it('もう場所が決まっている区画なら、そう伝える', async () => {
    setup({ placePlotId: 'sample-plot-1', onPlaceStarted: jest.fn() });
    await waitFor(() => expect(showWarning).toHaveBeenCalledWith('この区画の場所は、もう地図にあります'));
    expect(screen.queryByRole('complementary', { name: '場所を決める' })).toBeNull();
  });

  it('今の場所を確かめる区画では、そのままで合っていると答えられる', async () => {
    const plot = { ...(SAMPLE_UNPLACED[0]!.plots[0] as UnplacedPlot), physicalPlotId: 'sample-plot-1', displayNumber: '1', reason: 'check' as const, frameIds: ['sample-1'] };
    mocked.getUnplacedPlots.mockResolvedValue({
      success: true,
      data: { groups: [{ ...SAMPLE_UNPLACED[0]!, plots: [plot] }] },
    });
    setup();
    await openList();
    await click(/見本区/);
    await click(/1番/);
    await click('この場所で合っている');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith('sample-1', {
        updatedAt: UPDATED_AT,
        physicalPlotIds: ['sample-plot-1'],
      })
    );
  });

  it('契約中の区画は、今の場所を残したまま別の枠にもつなげる', async () => {
    setup();
    await press('sample-1');
    await click('場所を変える');
    await press('sample-6');
    fireEvent.click(await screen.findByRole('checkbox', { name: /今の場所も残す/ }));
    await click('ここに決める');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith('sample-6', {
        updatedAt: UPDATED_AT,
        physicalPlotIds: ['sample-plot-1'],
        keepOthers: true,
      })
    );
  });
});

describe('枠を足す', () => {
  const startAdding = async () => {
    await startPlacing();
    await press('sample-6');
    await click('隣に枠を足す');
    return panel('枠を足す');
  };
  const draft = async () => (await mapArea()).querySelector('[data-draft]');

  it('選んだ枠の隣に同じ形の枠を出し、動かして保存する', async () => {
    setup();
    const side = await startAdding();
    expect(await draft()).not.toBeNull();
    expect(side.getByLabelText('枠に書く番号')).toHaveValue('7');
    fireEvent.click(side.getByRole('button', { name: '下へ動かす' }));
    fireEvent.click(side.getByRole('button', { name: 'この枠を足す' }));
    await waitFor(() => expect(mocked.addFrame).toHaveBeenCalledTimes(1));
    const sent = mocked.addFrame.mock.calls[0]![0];
    expect(sent).toMatchObject({ sectionKey: '見本', label: '7', physicalPlotIds: ['sample-plot-7'] });
    // 元の枠は左上が (220, 100)・幅20。隣へ20、下へ少し動く
    expect(sent.corners[0]![0]).toBeCloseTo(240);
    expect(sent.corners[0]![1]).toBeGreaterThan(100);
  });

  it('地図の上で引っぱっても動く', async () => {
    setup();
    await startAdding();
    const before = (await draft())!.querySelector('polygon')!.getAttribute('points');
    const shape = (await draft())!.querySelector('polygon')!;
    const at = (x: number) => ({ clientX: x, clientY: 200, pointerId: 1, pointerType: 'mouse', button: 0 });
    fireEvent.pointerDown(shape, at(300));
    fireEvent.pointerMove(shape, at(340));
    fireEvent.pointerUp(shape, at(340));
    expect((await draft())!.querySelector('polygon')!.getAttribute('points')).not.toBe(before);
  });

  it('ほかのお墓の枠に重ねた時は知らせて、離すと消える', async () => {
    setup();
    const side = await startAdding();
    expect(side.queryByText(/重なっています/)).not.toBeInTheDocument();
    for (let i = 0; i < 12; i += 1) fireEvent.click(side.getByRole('button', { name: '左へ動かす' }));
    expect(side.getByRole('status')).toHaveTextContent(/枠と重なっています/);
    // 本当に重なっているお墓もあるので、足すことはできる
    expect(side.getByRole('button', { name: 'この枠を足す' })).toBeEnabled();
    for (let i = 0; i < 12; i += 1) fireEvent.click(side.getByRole('button', { name: '右へ動かす' }));
    expect(side.queryByText(/重なっています/)).not.toBeInTheDocument();
  });

  it('保存できない時は、理由を出して枠を残す', async () => {
    mocked.addFrame.mockResolvedValueOnce({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: '枠が地図の外にはみ出しています' },
    });
    setup();
    await startAdding();
    await click('この枠を足す');
    expect(await screen.findByText('枠が地図の外にはみ出しています')).toBeInTheDocument();
    expect(await draft()).not.toBeNull();
  });
});

/** 1つの枠の内容だけを変える */
const withDetail = (id: string, change: (detail: CemeteryFrameDetail) => CemeteryFrameDetail) =>
  mocked.getCemeteryMapFrame.mockImplementation(async (frameId) => {
    const data = sampleFrameDetail(frameId)!;
    return { success: true, data: frameId === id ? change(data) : data };
  });
const firstPlot = (detail: CemeteryFrameDetail, extra: Partial<CemeteryFrameDetail['plots'][0]>) => ({
  ...detail,
  plots: detail.plots.map((plot, i) => (i === 0 ? { ...plot, ...extra } : plot)),
});
/** 確かめる窓の中のボタン */
const answer = async (name: string) =>
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name }));

describe('区画を分ける', () => {
  const startSplit = async (id = 'sample-4') => {
    await press(id);
    await click('区画を分ける');
    const side = await panel('区画を分ける');
    await side.findAllByLabelText(/の行き先/);
    return side;
  };
  const drafts = async () => [...(await mapArea()).querySelectorAll('[data-draft]')];

  it('2・3・4つに分けた形を地図に出す', async () => {
    setup();
    const side = await startSplit();
    expect((await drafts()).map((item) => item.textContent)).toEqual(['4', '5']);
    fireEvent.click(side.getByRole('button', { name: '3つ' }));
    expect(await drafts()).toHaveLength(3);
    fireEvent.click(side.getByRole('button', { name: '4つ' }));
    expect(await drafts()).toHaveLength(4);
  });

  it('番号と区画を割り当てて保存し、分けた枠を見せる', async () => {
    setup();
    const side = await startSplit();
    fireEvent.change(side.getByLabelText('左から2つめの番号'), { target: { value: '5-1' } });
    fireEvent.click(side.getByRole('button', { name: 'この形に分ける' }));
    await waitFor(() => expect(mocked.splitFrame).toHaveBeenCalledTimes(1));
    const [id, input] = mocked.splitFrame.mock.calls[0]!;
    expect(id).toBe('sample-4');
    expect(input.updatedAt).toBe(UPDATED_AT);
    expect(input.parts.map(({ label, physicalPlotIds }) => [label, physicalPlotIds])).toEqual([
      ['4', ['sample-plot-4']],
      ['5-1', ['sample-plot-5']],
    ]);
    // 元の枠は左上が (172, 100)・幅20
    expect(input.parts[1]!.corners[0]![0]).toBeCloseTo(182);
    await panel('選んだ区画');
    expect(mocked.getCemeteryMap).toHaveBeenCalledTimes(2);
  });

  it('上下にも分けられる', async () => {
    setup();
    const side = await startSplit();
    fireEvent.click(side.getByRole('button', { name: '上下に分ける' }));
    expect(side.getByLabelText('上から1つめの番号')).toHaveValue('4');
    fireEvent.click(side.getByRole('button', { name: 'この形に分ける' }));
    await waitFor(() => expect(mocked.splitFrame).toHaveBeenCalledTimes(1));
    expect(mocked.splitFrame.mock.calls[0]![1].parts[1]!.corners[0]![1]).toBeCloseTo(107);
  });

  it('行き先の無い区画がある間は、理由を出して保存させない', async () => {
    withDetail('sample-4', (detail) => firstPlot(detail, { displayNumber: '4・5' }));
    setup();
    const side = await startSplit();
    expect(side.getByRole('button', { name: 'この形に分ける' })).toBeDisabled();
    expect(side.getByText('すべての区画の行き先を選ぶと、分けられます。')).toBeInTheDocument();
    fireEvent.change(side.getByLabelText('4・5番の行き先'), { target: { value: '1' } });
    expect(side.getByRole('button', { name: 'この形に分ける' })).toBeEnabled();
  });

  it('分けている間に別の枠を押しても、続けられる', async () => {
    setup();
    await startSplit();
    await press('sample-1');
    await panel('区画を分ける');
    expect(await drafts()).toHaveLength(2);
  });

  it('やめると、元の枠の欄に戻る', async () => {
    setup();
    const side = await startSplit();
    fireEvent.click(side.getByRole('button', { name: '戻る' }));
    await panel('選んだ区画');
    expect(await drafts()).toHaveLength(0);
  });

  it('ほかの人が先に直していたら、読み直した内容で分ける', async () => {
    mocked.splitFrame.mockResolvedValueOnce(conflict);
    setup();
    const side = await startSplit();
    fireEvent.click(side.getByRole('button', { name: 'この形に分ける' }));
    await side.findByText(CHANGED);
    withDetail('sample-4', (detail) => ({
      ...detail,
      updatedAt: '2026-01-02T00:00:00.000Z',
      plots: [detail.plots[0]!, { ...detail.plots[1]!, id: 'new-plot', displayNumber: '8' }],
    }));
    await click('地図を読み直す');
    fireEvent.change(await side.findByLabelText('8番の行き先'), { target: { value: '1' } });
    await click('この形に分ける');
    await waitFor(() => expect(mocked.splitFrame).toHaveBeenCalledTimes(2));
    const input = mocked.splitFrame.mock.calls[1]![1];
    expect(input.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(input.parts.map((part) => part.physicalPlotIds)).toEqual([['sample-plot-4'], ['new-plot']]);
  });

  it('施設の枠と、見るだけの人には出さない', async () => {
    const { unmount } = setup();
    await press('sample-hall');
    await screen.findByRole('heading', { name: '見本堂' });
    expect(screen.queryByRole('button', { name: '区画を分ける' })).toBeNull();
    unmount();
    setup({ canRegister: false });
    await press('sample-4');
    await screen.findByText('4番');
    expect(screen.queryByRole('button', { name: '区画を分ける' })).toBeNull();
  });
});

describe('元に戻す', () => {
  it('足した枠は、確かめてから消す', async () => {
    withDetail('sample-6', (detail) => ({ ...detail, undo: 'added' }));
    setup();
    await press('sample-6');
    await click('足した枠を消す');
    await answer('やめる');
    expect(mocked.undoFrame).not.toHaveBeenCalled();
    await click('足した枠を消す');
    await answer('枠を消す');
    await waitFor(() => expect(mocked.undoFrame).toHaveBeenCalledWith('sample-6', UPDATED_AT));
    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
  });

  it('分けた枠は、分ける前の枠に戻してその枠を見せる', async () => {
    withDetail('sample-6', (detail) => ({ ...detail, undo: 'split' }));
    mocked.undoFrame.mockResolvedValue({ success: true, data: { frameIds: ['sample-4'] } });
    setup();
    await press('sample-6');
    await click('分ける前に戻す');
    await answer('分ける前に戻す');
    expect(await screen.findByRole('heading', { name: '4・5番' })).toBeInTheDocument();
  });

  it('戻せない時は、理由を出す', async () => {
    withDetail('sample-6', (detail) => ({ ...detail, undo: 'split' }));
    mocked.undoFrame.mockResolvedValue({
      success: false,
      error: { code: 'CONFLICT', message: '分けた枠がさらに分けられています。先にそちらを元に戻してください' },
    });
    setup();
    await press('sample-6');
    await click('分ける前に戻す');
    await answer('分ける前に戻す');
    expect(await screen.findByText(/先にそちらを元に戻して/)).toBeInTheDocument();
  });

  it('もとからある枠と、見るだけの人には出さない', async () => {
    const { unmount } = setup();
    await press('sample-4');
    await button('区画を分ける');
    expect(screen.queryByRole('button', { name: /分ける前に戻す|足した枠を消す/ })).toBeNull();
    unmount();
    withDetail('sample-6', (detail) => ({ ...detail, undo: 'added' }));
    setup({ canRegister: false });
    await press('sample-6');
    await screen.findByRole('heading', { name: '番号なし' });
    expect(screen.queryByRole('button', { name: '足した枠を消す' })).toBeNull();
  });
});

describe('枠につながった区画を直す', () => {
  it('職員がつないだ区画だけ、確かめてから外せる', async () => {
    withDetail('sample-4', (detail) => firstPlot(detail, { linkSource: 'staff' }));
    setup();
    await press('sample-4');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'つなぎを外す' })).toHaveLength(1));
    await click('つなぎを外す');
    await answer('外す');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith('sample-4', {
        updatedAt: UPDATED_AT,
        physicalPlotIds: ['sample-plot-5'],
      })
    );
  });

  it('台帳の番号が変わった区画があれば知らせ、合っていると答えると印が消える', async () => {
    withDetail('sample-4', (detail) => firstPlot(detail, { linkSource: 'staff', needsCheck: true }));
    setup();
    await press('sample-4');
    expect(await screen.findByText(/場所を決めた後に、台帳の番号か区が変わりました/)).toBeInTheDocument();
    withDetail('sample-4', (detail) => firstPlot(detail, { linkSource: 'staff' }));
    await click('この場所で合っている');
    await waitFor(() =>
      expect(mocked.setFramePlots).toHaveBeenCalledWith('sample-4', {
        updatedAt: UPDATED_AT,
        physicalPlotIds: ['sample-plot-4', 'sample-plot-5'],
      })
    );
    await waitFor(() => expect(screen.queryByText(/台帳の番号か区が変わりました/)).toBeNull());
  });

  it('見るだけの人には、知らせだけを出す', async () => {
    withDetail('sample-4', (detail) => firstPlot(detail, { linkSource: 'staff', needsCheck: true }));
    setup({ canRegister: false });
    await press('sample-4');
    await screen.findByText(/台帳の番号か区が変わりました/);
    expect(screen.queryByRole('button', { name: /この場所で合っている|つなぎを外す/ })).toBeNull();
  });
});
