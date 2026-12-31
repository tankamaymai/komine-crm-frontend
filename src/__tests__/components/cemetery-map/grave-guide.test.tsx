import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GraveGuideDialog } from '@/components/cemetery-map/GraveGuideDialog';
import { GraveGuideSheet } from '@/components/cemetery-map/GraveGuideSheet';
import { getPlotMap } from '@/lib/api/plot-map';
import { SAMPLE_CEMETERY_MAP, sampleLocation } from '@/lib/cemetery-map/sample';
import type { CemeteryMapLocation } from '@/lib/cemetery-map/types';
import { PLOT_MAPS } from '@/lib/plot-maps/catalog';
import { printSvg } from '@/lib/print-svg';

jest.mock('@/lib/api/plot-map');
jest.mock('@/lib/print-svg', () => ({ printSvg: jest.fn(() => true) }));
const loadPlotMap = jest.mocked(getPlotMap);
const print = jest.mocked(printSvg);

const location = (id: string, over: Partial<CemeteryMapLocation> = {}) => ({
  ...(sampleLocation(`sample-contract-${id}`) as CemeteryMapLocation),
  ...over,
});
const sheet = (props: Partial<React.ComponentProps<typeof GraveGuideSheet>> = {}) =>
  render(
    <GraveGuideSheet
      map={SAMPLE_CEMETERY_MAP}
      location={location('1')}
      plotMap={null}
      showName
      printedOn="2026/12/31"
      {...props}
    />
  ).container;
const numbers = (value: string | null | undefined) => (value ?? '').split(' ').map(Number);

beforeEach(() => jest.clearAllMocks());

describe('お墓のご案内の紙', () => {
  it('誰の、どのお墓かと、霊園名・印刷日が入る', () => {
    const page = sheet();
    expect(page).toHaveTextContent('お墓のご案内');
    expect(page).toHaveTextContent('第1期 見本区 1番 ／ 見本 花子 様');
    expect(page).toHaveTextContent('黒崎小嶺霊園');
    expect(page).toHaveTextContent('印刷日 2026/12/31');
    expect(page.querySelector('svg')).toHaveAttribute('viewBox', '0 0 210 297');
  });

  it('名前を入れない時は、名前だけが消える', () => {
    const page = sheet({ showName: false });
    expect(page).toHaveTextContent('第1期 見本区 1番');
    expect(page).not.toHaveTextContent('花子');
    expect(page).not.toHaveTextContent('様');
  });

  it('全体の図の点線と、拡大した図の範囲が同じ', () => {
    const page = sheet();
    const area = page.querySelector('[data-guide-area]');
    const around = page.querySelector('[data-guide-around]');
    const rect = ['x', 'y', 'width', 'height'].map((name) => Number(area?.getAttribute(name)));
    expect(rect).toEqual(numbers(around?.getAttribute('viewBox')));
  });

  it('全体の図では、小さい名前も最低の大きさで出す', () => {
    const { base } = SAMPLE_CEMETERY_MAP;
    const map = {
      ...SAMPLE_CEMETERY_MAP,
      base: { ...base, landmarks: base.landmarks.map((mark) => ({ ...mark, size: 2 })) },
    };
    const whole = sheet({ map }).querySelector('[data-guide-area]')?.closest('svg');
    const label = [...(whole?.querySelectorAll('text') ?? [])].find(
      (text) => text.textContent === '見本の池'
    );
    const zoom = Number(/scale\(([\d.]+)\)/.exec(label?.getAttribute('transform') ?? '')?.[1]);
    const paper = Number(whole?.getAttribute('width')) / numbers(whole?.getAttribute('viewBox'))[2]!;
    const size = Number(label?.getAttribute('font-size')) * zoom * paper;
    expect(size).toBeGreaterThan(1.2);
  });

  it('案内する枠を、拡大した図で全部囲む', () => {
    const page = sheet({ location: location('1', { frameIds: ['sample-1', 'sample-2'] }) });
    expect(page.querySelectorAll('[data-guide-around] [data-guide-target]')).toHaveLength(2);
  });

  it('拡大した図には、まわりの枠の番号だけを出す', () => {
    const around = sheet().querySelector('[data-guide-around]');
    expect(around).toHaveTextContent('2');
    expect(around).not.toHaveTextContent('契約中');
    expect(around).not.toHaveTextContent('空き');
  });

  it('とても長い名前でも、紙の幅に収まる大きさにする', () => {
    const name = 'あ'.repeat(100);
    const page = sheet({ location: location('1', { contractorName: name }) });
    const line = page.querySelector('[data-guide-subject]');
    expect(Number(line?.getAttribute('font-size')) * 100).toBeLessThan(190);
  });

  it('建物の中の位置が分かる時は、並びの図に印を付け、向きが違うことを書く', () => {
    const page = sheet({
      location: location('8'),
      plotMap: {
        title: '見本堂',
        columns: 2,
        rows: 1,
        cells: [
          { row: 0, col: 0, label: '7', isTarget: false },
          { row: 0, col: 1, label: '8', isTarget: true },
        ],
      },
    });
    expect(page.querySelectorAll('[data-guide-cell="target"]')).toHaveLength(1);
    expect(page).toHaveTextContent('並びを示す図です。実際の向きと違うことがあります');
    expect(page.querySelector('[data-guide-area]')).toBeNull();
    expect(page.querySelector('[data-guide-around]')).toBeNull();
  });
});

describe('紙の見本', () => {
  const mapId = Object.keys(PLOT_MAPS)[0] as string;
  const definition = PLOT_MAPS[mapId]!;
  const cell = definition.cells[0]!;
  const show = async (over?: CemeteryMapLocation) => {
    const onClose = jest.fn();
    await act(async () => {
      render(<GraveGuideDialog map={SAMPLE_CEMETERY_MAP} location={over ?? location('1')} onClose={onClose} />);
    });
    return onClose;
  };
  const button = () => screen.getByRole('button', { name: '印刷する' });

  it('見えている紙をそのまま印刷に渡す', async () => {
    await show();
    fireEvent.click(button());
    const [svg, title] = print.mock.calls[0]!;
    expect(svg).toHaveTextContent('見本 花子 様');
    expect(title).toBe('お墓のご案内');
  });

  it('名前を外して印刷できる', async () => {
    await show();
    fireEvent.click(screen.getByRole('checkbox', { name: '名前を入れる' }));
    fireEvent.click(button());
    expect(print.mock.calls[0]![0]).not.toHaveTextContent('花子');
  });

  it('印刷の画面が開けなかった時は、そう伝える', async () => {
    print.mockReturnValueOnce(false);
    await show();
    fireEvent.click(button());
    expect(screen.getByRole('alert')).toHaveTextContent('印刷の画面を開けませんでした');
  });

  it('建物の中は区画図を読んでから出し、ほかの家の名前は載せない', async () => {
    loadPlotMap.mockResolvedValue({
      success: true,
      data: {
        mapId,
        positions: [],
        plots: [
          {
            id: 'target',
            plotNumber: cell.plotLabel,
            displayNumber: cell.plotLabel,
            areaName: definition.sectionKeys[0]!,
            areaSqm: 1,
            overlayStatus: 'contracted',
            contractorName: '架空 太郎',
            reservationDate: null,
            contractPlotId: null,
          },
        ],
      },
    });
    await show(location('8', { plotMapId: mapId, physicalPlotId: 'target' }));
    await waitFor(() => expect(document.querySelector('[data-guide-cell="target"]')).not.toBeNull());
    expect(document.body).not.toHaveTextContent('架空');
    expect(document.body).not.toHaveTextContent('契約');
  });

  it('区画図が読めない時は、建物のまわりの地図にして、そのことを伝える', async () => {
    loadPlotMap.mockRejectedValue(new Error('通信'));
    await show(location('8', { plotMapId: mapId }));
    expect(await screen.findByText(/建物の中の位置は載せられません/)).toBeInTheDocument();
    expect(document.querySelector('[data-guide-around]')).not.toBeNull();
    expect(button()).toBeEnabled();
  });

  it('区画図を読んでいる間は印刷させない', async () => {
    loadPlotMap.mockReturnValue(new Promise(() => {}));
    await show(location('8', { plotMapId: mapId }));
    expect(button()).toBeDisabled();
  });
});
