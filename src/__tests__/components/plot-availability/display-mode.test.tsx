import { act, fireEvent, render, screen } from '@testing-library/react';
import * as navigation from 'next/navigation';
import PlotAvailabilityManagement from '@/components/plot-availability-management';
import { getUnplacedPlots } from '@/lib/api/cemetery-map';
import { createPhysicalPlot } from '@/lib/api/plots';
import { SAMPLE_UNPLACED } from '@/lib/cemetery-map/sample';
import { PLOT_MAPS } from '@/lib/plot-maps/catalog';

let query = '';
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/plot-availability',
  useSearchParams: jest.fn(),
}));
jest.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: { role: 'operator' } }) }));
jest.mock('@/lib/api/plot-inventory', () =>
  Object.fromEntries(
    Object.keys(jest.requireActual('@/lib/api/plot-inventory')).map((name) => [
      name,
      jest.fn(async () => ({ success: false, error: { code: 'TEST', message: '' } })),
    ])
  )
);
jest.mock('@/lib/api/cemetery-map');
jest.mock('@/lib/api/plots');
jest.mock('@/lib/toast');
jest.mock('@/hooks/useMasters', () => ({ useMasters: () => ({ sectionNames: [] }) }));
jest.mock('@/components/cemetery-map/CemeteryMapView', () => ({
  CemeteryMapView: (props: {
    initialFrameId: string | null;
    initialLocateId: string | null;
    placePlotId: string | null;
    onPlaceStarted: () => void;
  }) => (
    <div data-testid="cemetery-map">
      {props.initialFrameId}
      {props.initialLocateId && `お墓 ${props.initialLocateId}`}
      {props.placePlotId && (
        <button onClick={props.onPlaceStarted}>場所を決める {props.placePlotId}</button>
      )}
    </div>
  ),
}));
jest.mock('@/components/plot-map/PlotMapSection', () => ({ PlotMapSection: () => <div /> }));

beforeEach(() => {
  query = '';
  jest.mocked(navigation.useSearchParams).mockImplementation(
    () => new URLSearchParams(query) as unknown as ReturnType<typeof navigation.useSearchParams>
  );
});

/** 描いて、一覧の読み込みが終わるまで待つ */
const show = () =>
  act(async () => {
    render(<PlotAvailabilityManagement />);
  });

const mode = (name: string) => screen.getByRole('button', { name });

describe('区画残数管理の表示形式', () => {
  it('最初に霊園地図を出し、効かない絞り込みは隠す', async () => {
    await show();
    expect(screen.getByTestId('cemetery-map')).toBeInTheDocument();
    expect(mode('霊園地図')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('絞り込み')).toBeNull();
  });

  it('住所の枠を地図に渡す', async () => {
    query = 'frame=abc';
    await show();
    expect(screen.getByTestId('cemetery-map')).toHaveTextContent('abc');
  });

  it('台帳から来た時は、案内するお墓の契約を地図に渡す', async () => {
    query = 'locate=contract-1';
    await show();
    expect(screen.getByTestId('cemetery-map')).toHaveTextContent('お墓 contract-1');
  });

  it('区画図の住所で開いた時は、今までどおり区画別を出す', async () => {
    query = `map=${Object.keys(PLOT_MAPS)[0]}`;
    await show();
    expect(screen.queryByTestId('cemetery-map')).toBeNull();
    expect(mode('区画別')).toHaveAttribute('aria-pressed', 'true');
  });

  it('区画別に切り替えられる', async () => {
    await show();
    await act(async () => {
      fireEvent.click(mode('区画別'));
    });
    expect(screen.queryByTestId('cemetery-map')).toBeNull();
    expect(screen.getByText('絞り込み')).toBeInTheDocument();
  });
});

describe('空き区画を登録した後', () => {
  /** 一覧の「空き区画」9番を登録したことにする */
  const register = async (id = 'sample-plot-9') => {
    jest.mocked(createPhysicalPlot).mockResolvedValue({
      success: true,
      data: { id },
    } as Awaited<ReturnType<typeof createPhysicalPlot>>);
    await show();
    fireEvent.click(mode('区画別'));
    fireEvent.click(screen.getByRole('button', { name: /空き区画を登録/ }));
    fireEvent.change(screen.getByLabelText(/区画No/), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText(/エリア/), { target: { value: '見本' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '登録' }));
    });
  };

  beforeEach(() => {
    jest
      .mocked(getUnplacedPlots)
      .mockResolvedValue({ success: true, data: { groups: SAMPLE_UNPLACED } });
  });

  it('地図に場所が無ければ、そのまま地図で決められる', async () => {
    await register();
    fireEvent.click(await screen.findByRole('button', { name: '地図で場所を決める' }));
    fireEvent.click(await screen.findByRole('button', { name: '場所を決める sample-plot-9' }));
    // 始まったら頼んだことを消す。表示を切り替えて戻った時に、また始めないため
    expect(screen.getByTestId('cemetery-map')).toBeEmptyDOMElement();
  });

  it('「あとで」なら、今の表示のまま', async () => {
    await register();
    fireEvent.click(await screen.findByRole('button', { name: 'あとで' }));
    expect(screen.queryByTestId('cemetery-map')).toBeNull();
  });

  it('番号が合って自動でつながった区画では聞かない', async () => {
    await register('already-on-map');
    expect(getUnplacedPlots).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '地図で場所を決める' })).toBeNull();
  });
});
