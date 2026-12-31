import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CemeteryMapView } from '@/components/cemetery-map/CemeteryMapView';
import * as api from '@/lib/api/cemetery-map';
import {
  SAMPLE_CEMETERY_MAP,
  SAMPLE_CEMETERY_STATUSES,
  sampleFrameDetail,
  sampleLocation,
  sampleSearch,
} from '@/lib/cemetery-map/sample';
import type { CemeteryFrameDetail, CemeteryMapLocation } from '@/lib/cemetery-map/types';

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
const getMap = jest.mocked(api.getCemeteryMap);
const getStatuses = jest.mocked(api.getCemeteryMapStatuses);
const getFrame = jest.mocked(api.getCemeteryMapFrame);
const search = jest.mocked(api.searchCemeteryMap);
const locate = jest.mocked(api.locateContractPlot);
const failed = { success: false as const, error: { code: 'X', message: '裏側の文' } };

beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState(null, '', '/plot-availability');
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, toJSON: () => ({}),
  } as DOMRect);
  getMap.mockResolvedValue({ success: true, data: { map: SAMPLE_CEMETERY_MAP } });
  getStatuses.mockResolvedValue({ success: true, data: { statuses: SAMPLE_CEMETERY_STATUSES } });
  getFrame.mockImplementation(async (id) => {
    const data = sampleFrameDetail(id);
    return data ? { success: true, data } : failed;
  });
  search.mockImplementation(async (query) => ({ success: true, data: sampleSearch(query) }));
  locate.mockImplementation(async (id) => {
    const data = sampleLocation(id);
    return data ? { success: true, data } : failed;
  });
});
afterEach(() => jest.restoreAllMocks());

const setup = (props: Partial<React.ComponentProps<typeof CemeteryMapView>> = {}) => {
  const onShowSections = jest.fn();
  const element = (next: typeof props = {}) => (
    <CemeteryMapView canRegister initialFrameId={null} initialLocateId={null} refreshKey={0} onShowSections={onShowSections} {...props} {...next} />
  );
  const view = render(element());
  return { onShowSections, rerender: (next: typeof props) => view.rerender(element(next)) };
};

const press = async (id: string) => {
  const area = await screen.findByRole('group', { name: /霊園の地図/ });
  const frame = area.querySelector(`[data-frame-id="${id}"]`) as Element;
  const point = { clientX: 300, clientY: 200, pointerId: 1, pointerType: 'mouse', button: 0 };
  fireEvent.pointerDown(frame, point);
  fireEvent.pointerUp(frame, point);
};
const panel = () => screen.findByRole('complementary', { name: '選んだ区画' });

describe('CemeteryMapView', () => {
  it('契約中の枠を押すと、契約者と台帳への入口が出る', async () => {
    setup();
    await press('sample-1');
    const side = within(await panel());
    expect(await side.findByText('見本 花子 様')).toBeInTheDocument();
    expect(side.getByText('契約中')).toBeInTheDocument();
    expect(side.getByText(/見本区/)).toBeInTheDocument();
    expect(side.getByRole('link', { name: '台帳を開く' })).toHaveAttribute('href', '/plots/sample-contract-1');
  });

  it('地図そのものには契約者の名前を出さない', async () => {
    setup();
    await press('sample-1');
    await within(await panel()).findByText('見本 花子 様');
    expect(within(screen.getByRole('group', { name: /霊園の地図/ })).queryByText(/花子/)).toBeNull();
  });

  it('空きの枠は、登録できる人にだけ新規登録への入口を出す', async () => {
    setup();
    await press('sample-3');
    expect(await within(await panel()).findByRole('link', { name: '新規登録へ' })).toHaveAttribute('href', '/plots/new');
  });

  it('見るだけの人には、新規登録への入口を出さない', async () => {
    setup({ canRegister: false });
    await press('sample-3');
    const side = within(await panel());
    expect(await side.findByText('3.6㎡')).toBeInTheDocument();
    expect(side.queryByRole('link', { name: '新規登録へ' })).toBeNull();
  });

  it('売却不可の枠では、中の区画が空きでも新規登録への入口を出さない', async () => {
    const vacant = sampleFrameDetail('sample-3') as CemeteryFrameDetail;
    getFrame.mockResolvedValue({ success: true, data: { ...vacant, status: 'unsellable' } });
    setup();
    await press('sample-3');
    const side = within(await panel());
    expect(await side.findByText('この区画は売却できません。')).toBeInTheDocument();
    expect(side.getByText('3.6㎡')).toBeInTheDocument();
    expect(side.queryByRole('link', { name: '新規登録へ' })).toBeNull();
  });

  it('1つの枠に2区画ある時は、両方を出す', async () => {
    setup();
    await press('sample-4');
    const side = within(await panel());
    expect(await side.findAllByText('3.6㎡')).toHaveLength(2);
    expect(side.getByText('一部空き')).toBeInTheDocument();
    expect(side.getByText('空き')).toBeInTheDocument();
  });

  it('台帳とつながっていない枠は、空きとは言わない', async () => {
    setup();
    await press('sample-6');
    const side = within(await panel());
    expect(
      await side.findByText('この番号は台帳の区画と結びついていません。空きかどうかは分かりません。')
    ).toBeInTheDocument();
    expect(side.queryByRole('link')).toBeNull();
  });

  it('選んだ枠を住所に残し、閉じると消す', async () => {
    setup();
    await press('sample-1');
    expect(new URLSearchParams(window.location.search).get('frame')).toBe('sample-1');
    fireEvent.click(within(await panel()).getByRole('button', { name: '閉じる' }));
    expect(window.location.search).toBe('');
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('住所に枠があれば、その枠を選んだ状態で開く', async () => {
    setup({ initialFrameId: 'sample-2' });
    expect(await within(await panel()).findByText('2026/01/15')).toBeInTheDocument();
  });

  it('住所の枠が地図に無い時は、何も選ばずに開く', async () => {
    setup({ initialFrameId: 'gone' });
    await screen.findByRole('group', { name: /霊園の地図/ });
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(getFrame).not.toHaveBeenCalled();
  });

  it('続けて別の枠を押した時、遅れて届いた前の枠の内容を出さない', async () => {
    let finishFirst: (value: { success: true; data: CemeteryFrameDetail }) => void = () => {};
    getFrame.mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }));
    setup();
    await press('sample-1');
    await press('sample-3');
    const side = within(await panel());
    await side.findByRole('link', { name: '新規登録へ' });
    await act(async () => finishFirst({ success: true, data: sampleFrameDetail('sample-1')! }));
    expect(side.queryByText('見本 花子 様')).toBeNull();
  });

  it('枠の内容を読めない時は、そう出してやり直せる', async () => {
    getFrame.mockResolvedValueOnce(failed);
    setup();
    await press('sample-1');
    const side = within(await panel());
    expect(await side.findByText('区画の内容を読み込めませんでした')).toBeInTheDocument();
    fireEvent.click(side.getByRole('button', { name: 'もう一度' }));
    expect(await side.findByText('見本 花子 様')).toBeInTheDocument();
  });

  it('地図をまだ取り込んでいない時は、今までの表示へ案内する', async () => {
    getMap.mockResolvedValue({ success: true, data: { map: null } });
    const { onShowSections } = setup();
    expect(await screen.findByText('地図のデータがまだ入っていません')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '区画別を見る' }));
    expect(onShowSections).toHaveBeenCalled();
  });

  it('地図を読めない時は、もう一度読み込める', async () => {
    getMap.mockResolvedValueOnce(failed);
    setup();
    expect(await screen.findByText('地図を読み込めませんでした')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'もう一度' }));
    expect(await screen.findByRole('group', { name: /霊園の地図/ })).toBeInTheDocument();
  });

  it('状態だけ読めない時は、地図は出して、色がない理由を伝える', async () => {
    getStatuses.mockResolvedValue(failed);
    setup();
    expect(await screen.findByRole('group', { name: /霊園の地図/ })).toBeInTheDocument();
    expect(screen.getByText('契約の状態を読み込めません')).toBeInTheDocument();
    expect(screen.queryByText('契約中')).toBeNull();
  });

  it('空き区画を登録した後は、状態を読み直す', async () => {
    const { rerender } = setup();
    await screen.findByRole('group', { name: /霊園の地図/ });
    const before = getStatuses.mock.calls.length;
    rerender({ refreshKey: 1 });
    await waitFor(() => expect(getStatuses.mock.calls.length).toBe(before + 1));
  });
});

describe('お墓を探して案内する', () => {
  const guide = () => screen.findByRole('complementary', { name: 'ご案内するお墓' });
  const params = () => new URLSearchParams(window.location.search);
  const marked = () => document.querySelector('[data-marked-frame]')?.getAttribute('data-marked-frame');
  const located = (over: Partial<CemeteryMapLocation>) =>
    locate.mockResolvedValue({ success: true, data: { ...sampleLocation('sample-contract-1')!, ...over } });
  const pick = async (word: string) => {
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: word } });
    fireEvent.submit(screen.getByRole('search'));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(word) }));
  };

  it('名前で探して選ぶと、地図に印が付き、契約者と番号が出る', async () => {
    setup();
    await pick('一郎');
    const side = within(await guide());
    expect(await side.findByText('見本 一郎 様')).toBeInTheDocument();
    expect(side.getByRole('heading', { name: '4番' })).toBeInTheDocument();
    expect(marked()).toBe('sample-4');
    expect(side.getByRole('link', { name: '台帳を開く' })).toHaveAttribute('href', '/plots/sample-contract-4');
    expect(side.getByRole('button', { name: 'ご案内を印刷する' })).toBeEnabled();
  });

  it('選んだお墓は番号だけを住所に残し、名前は残さない', async () => {
    window.history.replaceState(null, '', '/plot-availability?frame=sample-2');
    setup({ initialFrameId: 'sample-2' });
    await pick('一郎');
    await within(await guide()).findByText('見本 一郎 様');
    expect(params().get('locate')).toBe('sample-contract-4');
    expect(params().get('frame')).toBeNull();
    expect(decodeURIComponent(window.location.href)).not.toContain('一郎');
    expect(screen.queryByRole('complementary', { name: '選んだ区画' })).toBeNull();
  });

  it('地図の枠を押すと、案内の印と住所を消してその区画を見せる', async () => {
    window.history.replaceState(null, '', '/plot-availability?locate=sample-contract-1');
    setup({ initialLocateId: 'sample-contract-1' });
    await within(await guide()).findByText('見本 花子 様');
    await press('sample-3');
    await panel();
    expect(marked()).toBeUndefined();
    expect(params().get('locate')).toBeNull();
    expect(params().get('frame')).toBe('sample-3');
  });

  it('場所が未登録なら、区の範囲だけを示して印刷はさせない', async () => {
    setup({ initialLocateId: 'sample-contract-7' });
    const side = within(await guide());
    expect(await side.findByText(/場所が未登録です/)).toBeInTheDocument();
    expect(side.queryByRole('button', { name: 'ご案内を印刷する' })).toBeNull();
    expect(document.querySelector('[data-marked-section]')).not.toBeNull();
  });

  it('解約済みなら、そう伝えて印刷はさせない', async () => {
    located({ state: 'terminated', status: 'vacant', frameIds: [], sectionKey: null });
    setup({ initialLocateId: 'sample-contract-1' });
    const side = within(await guide());
    expect(await side.findByText(/この契約は解約済みです/)).toBeInTheDocument();
    expect(side.queryByRole('button', { name: 'ご案内を印刷する' })).toBeNull();
  });

  it('合祀の予定日を過ぎていたら、確かめるまで印刷できない', async () => {
    located({ burialDue: true });
    setup({ initialLocateId: 'sample-contract-1' });
    const side = within(await guide());
    expect(await side.findByText(/合祀に移したあとでないか/)).toBeInTheDocument();
    expect(side.getByRole('button', { name: 'ご案内を印刷する' })).toBeDisabled();
    fireEvent.click(side.getByRole('checkbox', { name: /確かめました/ }));
    expect(side.getByRole('button', { name: 'ご案内を印刷する' })).toBeEnabled();
  });

  it('「ご案内を印刷する」で紙の見本が開き、閉じると地図へ戻る', async () => {
    setup({ initialLocateId: 'sample-contract-1' });
    fireEvent.click(await screen.findByRole('button', { name: 'ご案内を印刷する' }));
    const paper = await screen.findByRole('dialog', { name: 'お墓のご案内' });
    expect(paper).toHaveTextContent('見本 花子 様');
    fireEvent.click(within(paper).getAllByRole('button', { name: '閉じる' })[0]!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(marked()).toBe('sample-1');
  });

  it('枠の欄の「案内を印刷」は、そのまま紙の見本を開く', async () => {
    setup();
    await press('sample-1');
    fireEvent.click(await screen.findByRole('button', { name: '案内を印刷' }));
    expect(await screen.findByRole('dialog', { name: 'お墓のご案内' })).toBeInTheDocument();
  });

  it('枠の欄から来ても、合祀の予定日を過ぎていたら先に確かめてもらう', async () => {
    located({ burialDue: true });
    setup();
    await press('sample-1');
    fireEvent.click(await screen.findByRole('button', { name: '案内を印刷' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: /確かめました/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'ご案内を印刷する' }));
    expect(await screen.findByRole('dialog', { name: 'お墓のご案内' })).toBeInTheDocument();
  });

  it('場所を読めなかった時は、もう一度試せる', async () => {
    locate.mockRejectedValueOnce(new Error('通信'));
    setup({ initialLocateId: 'sample-contract-1' });
    const side = within(await guide());
    expect(await side.findByRole('alert')).toHaveTextContent('お墓の場所を読み込めませんでした');
    fireEvent.click(side.getByRole('button', { name: 'もう一度' }));
    expect(await side.findByText('見本 花子 様')).toBeInTheDocument();
  });

  it('別のお墓を選び直した時、前のお墓の返事が遅れて届いても入れ替わらない', async () => {
    let finishOld!: () => void;
    locate.mockReturnValueOnce(
      new Promise((resolve) => {
        finishOld = () => resolve({ success: true, data: sampleLocation('sample-contract-1')! });
      })
    );
    setup({ initialLocateId: 'sample-contract-1' });
    await pick('一郎');
    await within(await guide()).findByText('見本 一郎 様');
    await act(async () => finishOld());
    expect(within(await guide()).getByText('見本 一郎 様')).toBeInTheDocument();
    expect(marked()).toBe('sample-4');
  });

  it('閉じると、印と住所が消える', async () => {
    window.history.replaceState(null, '', '/plot-availability?locate=sample-contract-1');
    setup({ initialLocateId: 'sample-contract-1' });
    await within(await guide()).findByText('見本 花子 様');
    fireEvent.click(within(await guide()).getByRole('button', { name: '閉じる' }));
    expect(marked()).toBeUndefined();
    expect(params().get('locate')).toBeNull();
  });
});
