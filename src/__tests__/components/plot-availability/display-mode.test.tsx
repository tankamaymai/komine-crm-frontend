import { act, fireEvent, render, screen } from '@testing-library/react';
import * as navigation from 'next/navigation';
import PlotAvailabilityManagement from '@/components/plot-availability-management';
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
jest.mock('@/hooks/useMasters', () => ({ useMasters: () => ({ sectionNames: [] }) }));
jest.mock('@/components/cemetery-map/CemeteryMapView', () => ({
  CemeteryMapView: (props: { initialFrameId: string | null; initialLocateId: string | null }) => (
    <div data-testid="cemetery-map">
      {props.initialFrameId}
      {props.initialLocateId && `お墓 ${props.initialLocateId}`}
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
