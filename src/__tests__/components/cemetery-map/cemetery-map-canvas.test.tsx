import { act, fireEvent, render, screen } from '@testing-library/react';
import { CemeteryMapCanvas } from '@/components/cemetery-map/CemeteryMapCanvas';
import { SAMPLE_CEMETERY_MAP, SAMPLE_CEMETERY_STATUSES } from '@/lib/cemetery-map/sample';
import type { MapPoint } from '@/lib/cemetery-map/types';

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

let screenSize = { width: 800, height: 600 };
let notifyResize: () => void = () => {};
const OriginalResizeObserver = global.ResizeObserver;

beforeEach(() => {
  screenSize = { width: 800, height: 600 };
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        x: 0, y: 0, left: 0, top: 0,
        right: screenSize.width, bottom: screenSize.height,
        ...screenSize,
        toJSON: () => ({}),
      }) as DOMRect
  );
  global.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) {
      notifyResize = () => callback([], this as unknown as ResizeObserver);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  jest.restoreAllMocks();
  global.ResizeObserver = OriginalResizeObserver;
});

const area = () => screen.getByRole('group', { name: /霊園の地図/ });
const svg = () => area().querySelector('svg') as SVGSVGElement;
const viewBox = () => (svg().getAttribute('viewBox') ?? '').split(' ').map(Number) as [number, number, number, number];
const frame = (id: string) => area().querySelector(`[data-frame-id="${id}"]`) as Element;
const at = (clientX: number, clientY: number, pointerId = 1, pointerType = 'mouse') => ({
  clientX, clientY, pointerId, pointerType, button: 0, buttons: 1, bubbles: true,
});

function setup(
  props: Partial<React.ComponentProps<typeof CemeteryMapCanvas>> = {}
) {
  const onSelect = jest.fn();
  const element = (next: typeof props = {}) => (
    <CemeteryMapCanvas
      map={SAMPLE_CEMETERY_MAP}
      statuses={SAMPLE_CEMETERY_STATUSES}
      selectedId={null}
      mark={null}
      onSelect={onSelect}
      {...props}
      {...next}
    />
  );
  const view = render(element());
  return { onSelect, rerender: (next: typeof props) => view.rerender(element(next)) };
}

describe('CemeteryMapCanvas', () => {
  it('最初は霊園の全体が入っている', () => {
    setup();
    const [x, y, w, h] = viewBox();
    expect(x).toBeLessThanOrEqual(20);
    expect(y).toBeLessThanOrEqual(20);
    expect(x + w).toBeGreaterThanOrEqual(380);
    expect(y + h).toBeGreaterThanOrEqual(280);
  });

  it('枠・番号・区の名前・目印を描く', () => {
    setup();
    expect(area().querySelectorAll('[data-frame-id]')).toHaveLength(SAMPLE_CEMETERY_MAP.frames.length);
    for (const text of ['4・5', '見本区', '見本の池']) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('枠を押すと、その枠を選ぶ', () => {
    const { onSelect } = setup();
    fireEvent.pointerDown(frame('sample-3'), at(300, 200));
    fireEvent.pointerUp(frame('sample-3'), at(302, 201));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('sample-3');
  });

  it('枠のない所を押すと、選択を外す', () => {
    const { onSelect } = setup({ selectedId: 'sample-3' });
    fireEvent.pointerDown(svg(), at(10, 10));
    fireEvent.pointerUp(svg(), at(10, 10));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it('枠の上から動かした時は、地図が動くだけで選ばない', () => {
    const { onSelect } = setup();
    fireEvent.click(screen.getByRole('button', { name: '拡大' }));
    fireEvent.click(screen.getByRole('button', { name: '拡大' }));
    const before = viewBox();
    fireEvent.pointerDown(frame('sample-3'), at(300, 200));
    fireEvent.pointerMove(svg(), at(340, 200));
    fireEvent.pointerUp(svg(), at(340, 200));
    expect(onSelect).not.toHaveBeenCalled();
    expect(viewBox()[0]).toBeLessThan(before[0]);
  });

  it('指2本で広げると、拡大するだけで選ばない', () => {
    const { onSelect } = setup();
    const before = viewBox();
    fireEvent.pointerDown(frame('sample-3'), at(300, 300, 1, 'touch'));
    fireEvent.pointerDown(svg(), at(400, 300, 2, 'touch'));
    fireEvent.pointerMove(svg(), at(500, 300, 2, 'touch'));
    fireEvent.pointerUp(svg(), at(500, 300, 2, 'touch'));
    fireEvent.pointerUp(svg(), at(300, 300, 1, 'touch'));
    expect(viewBox()[2]).toBeCloseTo(before[2] / 2, 3);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('小さくて番号が読めない大きさの時に墓所を押すと、選ばずに近づく', () => {
    screenSize = { width: 200, height: 150 };
    const { onSelect } = setup();
    const before = viewBox();
    fireEvent.pointerDown(frame('sample-3'), at(80, 50, 1, 'touch'));
    fireEvent.pointerUp(frame('sample-3'), at(80, 50, 1, 'touch'));
    expect(onSelect).not.toHaveBeenCalled();
    expect(viewBox()[2]).toBeLessThan(before[2]);
    fireEvent.pointerDown(frame('sample-3'), at(80, 50, 1, 'touch'));
    fireEvent.pointerUp(frame('sample-3'), at(80, 50, 1, 'touch'));
    expect(onSelect).toHaveBeenCalledWith('sample-3');
  });

  it('ホイールで拡大し、「全体に戻す」で元に戻る', () => {
    setup();
    const before = viewBox();
    fireEvent.wheel(svg(), { deltaY: -300, clientX: 400, clientY: 300 });
    expect(viewBox()[2]).toBeLessThan(before[2]);
    fireEvent.click(screen.getByRole('button', { name: '全体に戻す' }));
    expect(viewBox()).toEqual(before);
  });

  it('キーボードだけでも拡大・移動できる', () => {
    setup();
    fireEvent.keyDown(area(), { key: '+' });
    fireEvent.keyDown(area(), { key: '+' });
    const before = viewBox();
    fireEvent.keyDown(area(), { key: 'ArrowRight' });
    expect(viewBox()[0]).toBeGreaterThan(before[0]);
    expect(viewBox()[2]).toBeCloseTo(before[2], 6);
  });

  it('最初から選ばれている枠には、近づいて開く', () => {
    setup({ selectedId: 'sample-6' });
    const [x, , w] = viewBox();
    expect(w).toBeLessThan(200);
    expect(x + w / 2).toBeCloseTo(230, 0);
    expect(area().querySelector('[data-selected-frame="sample-6"]')).toBeInTheDocument();
  });

  it('状態を読めていない時は、どの枠にも状態の色を付けない', () => {
    const { rerender } = setup();
    const colored = frame('sample-3').getAttribute('fill');
    rerender({ statuses: null });
    const fills = new Set(
      ['sample-1', 'sample-2', 'sample-3', 'sample-4', 'sample-5'].map((id) => frame(id).getAttribute('fill'))
    );
    expect(fills.size).toBe(1);
    expect(fills.has(colored)).toBe(false);
  });

  it('全体を見ている時は、画面の大きさが変わっても全体が入ったまま', () => {
    setup();
    screenSize = { width: 400, height: 600 };
    act(() => notifyResize());
    const [x, , w, h] = viewBox();
    expect(x).toBeLessThanOrEqual(20);
    expect(x + w).toBeGreaterThanOrEqual(380);
    expect(w / h).toBeCloseTo(400 / 600, 5);
  });

  it('引いている時は番号を隠し、大きく拡大した時は枠の線を細くする', () => {
    screenSize = { width: 300, height: 300 };
    setup();
    expect(area()).toHaveAttribute('data-far');
    expect(area()).not.toHaveAttribute('data-near');
    for (let i = 0; i < 12; i++) fireEvent.click(screen.getByRole('button', { name: '拡大' }));
    expect(area()).not.toHaveAttribute('data-far');
    expect(area()).toHaveAttribute('data-near');
  });

  it('横に詳しい欄が開いて狭くなっても、選んだ枠が外に出ない', () => {
    const { rerender } = setup();
    fireEvent.wheel(svg(), { deltaY: -500, clientX: 200, clientY: 200 });
    // 右の端に近い墓所を選ぶ
    const [x, , w] = viewBox();
    const visible = SAMPLE_CEMETERY_MAP.frames
      .filter((f) => f.kind === 'grave' && f.corners.every(([px]) => px >= x && px <= x + w))
      .at(-1);
    if (!visible) throw new Error('見えている墓所がない');
    expect(visible.corners[1]![0]).toBeGreaterThan(x + w / 2);
    rerender({ selectedId: visible.id });
    screenSize = { width: 300, height: 600 };
    act(() => notifyResize());
    const [nx, , nw] = viewBox();
    for (const [px] of visible.corners) {
      expect(px).toBeGreaterThanOrEqual(nx);
      expect(px).toBeLessThanOrEqual(nx + nw);
    }
  });
});

describe('案内するお墓の印', () => {
  const marked = () =>
    [...area().querySelectorAll('[data-marked-frame]')].map((e) => e.getAttribute('data-marked-frame'));
  const isVisible = (id: string) => {
    const [x, y, w, h] = viewBox();
    const target = SAMPLE_CEMETERY_MAP.frames.find((f) => f.id === id)!;
    return target.corners.every(([px, py]) => px >= x && px <= x + w && py >= y && py <= y + h);
  };

  it('一つのお墓が複数の枠を使っている時は、すべてに印を付けて全部を見せる', () => {
    setup({ mark: { key: 'a', frameIds: ['sample-1', 'sample-6'], sectionKey: '見本' } });
    expect(marked()).toEqual(['sample-1', 'sample-6']);
    expect(isVisible('sample-1')).toBe(true);
    expect(isVisible('sample-6')).toBe(true);
  });

  it('あとから選ばれたお墓へ、地図を動かして近づく', () => {
    const { rerender } = setup();
    const before = viewBox()[2];
    rerender({ mark: { key: 'a', frameIds: ['sample-hall'], sectionKey: '見本堂' } });
    expect(viewBox()[2]).toBeLessThan(before);
    expect(isVisible('sample-hall')).toBe(true);
  });

  it('同じ印のまま描き直しても、動かした地図を戻さない', () => {
    const mark = { key: 'a', frameIds: ['sample-1'], sectionKey: '見本' };
    const { rerender } = setup({ mark });
    fireEvent.keyDown(area(), { key: 'ArrowRight' });
    const moved = viewBox();
    rerender({ mark: { ...mark } });
    expect(viewBox()).toEqual(moved);
  });

  it('同じお墓をもう一度選んだ時は、また近づく', () => {
    const mark = { key: 'a', frameIds: ['sample-1'], sectionKey: '見本' };
    const { rerender } = setup({ mark });
    const close = viewBox();
    fireEvent.click(screen.getByRole('button', { name: '全体に戻す' }));
    expect(viewBox()[2]).toBeGreaterThan(close[2]);
    rerender({ mark: { ...mark, key: 'b' } });
    expect(viewBox()).toEqual(close);
  });

  it('場所が未登録の時は、枠ではなく区の範囲を示す', () => {
    setup({ mark: { key: 'a', frameIds: [], sectionKey: '見本' } });
    expect(marked()).toEqual([]);
    expect(area().querySelector('[data-marked-section="見本"]')).not.toBeNull();
  });

  it('どこか分からない時は、全体を見せたままにする', () => {
    const { rerender } = setup();
    const whole = viewBox();
    rerender({ mark: { key: 'a', frameIds: [], sectionKey: null } });
    expect(viewBox()).toEqual(whole);
  });
});

describe('地図を直す時', () => {
  it('枠が増えて地図が新しくなっても、見ている範囲は変わらない', () => {
    const { rerender } = setup();
    fireEvent.click(screen.getByRole('button', { name: '拡大' }));
    fireEvent.click(screen.getByRole('button', { name: '拡大' }));
    const before = viewBox();

    const [first] = SAMPLE_CEMETERY_MAP.frames;
    rerender({
      map: {
        ...SAMPLE_CEMETERY_MAP,
        frames: [...SAMPLE_CEMETERY_MAP.frames, { ...first!, id: 'added' }],
      },
    });
    expect(frame('added')).toBeInTheDocument();
    viewBox().forEach((value, index) => expect(value).toBeCloseTo(before[index]!));
  });

  describe('直している途中の枠', () => {
    const corners: MapPoint[] = [[200, 120], [220, 120], [220, 134], [200, 134]];
    const drafts = [{ key: 'new', corners, label: '12' }];
    const draft = () => area().querySelector('[data-draft="new"]') as Element;

    it('引っぱると、地図の長さで動いた分を知らせ、地図は動かさない', () => {
      const onDraftMove = jest.fn();
      const { onSelect } = setup({ drafts, onDraftMove });
      const before = viewBox();
      const scale = screenSize.width / before[2];

      fireEvent.pointerDown(draft(), at(300, 200));
      fireEvent.pointerMove(draft(), at(330, 220));
      fireEvent.pointerUp(draft(), at(330, 220));

      expect(onDraftMove).toHaveBeenCalledTimes(1);
      const [dx, dy] = onDraftMove.mock.calls[0];
      expect(dx).toBeCloseTo(30 / scale);
      expect(dy).toBeCloseTo(20 / scale);
      expect(viewBox()).toEqual(before);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('押しただけでは、選択も動きも起きない', () => {
      const onDraftMove = jest.fn();
      const { onSelect } = setup({ drafts, onDraftMove });
      fireEvent.pointerDown(draft(), at(300, 200));
      fireEvent.pointerUp(draft(), at(301, 200));
      expect(onDraftMove).not.toHaveBeenCalled();
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('動かせない下書きの上から引っぱると、地図が動く', () => {
      setup({ drafts });
      fireEvent.click(screen.getByRole('button', { name: '拡大' }));
      const before = viewBox();
      fireEvent.pointerDown(draft(), at(300, 200));
      fireEvent.pointerMove(draft(), at(340, 200));
      expect(viewBox()[0]).toBeLessThan(before[0]);
    });
  });

  it('候補の枠に印を付け、指した所へ近づく', () => {
    const { rerender } = setup({ candidateIds: ['sample-2', 'sample-3'] });
    expect(area().querySelectorAll('[data-candidate-frame]')).toHaveLength(2);

    const whole = viewBox();
    const points = SAMPLE_CEMETERY_MAP.frames[1]!.corners;
    rerender({ candidateIds: ['sample-2', 'sample-3'], focusOn: { key: 'a', points } });
    const [x, y, w, h] = viewBox();
    expect(w).toBeLessThan(whole[2]);
    expect(x).toBeLessThanOrEqual(points[0]![0]);
    expect(x + w).toBeGreaterThanOrEqual(points[1]![0]);
    expect(y).toBeLessThanOrEqual(points[0]![1]);
    expect(y + h).toBeGreaterThanOrEqual(points[2]![1]);
  });
});
