import { render, screen, within } from '@testing-library/react';
import EditPlotPage from '@/app/(main)/plots/[id]/edit/page';
import { usePlotDetail } from '@/hooks/usePlots';

jest.mock('next/navigation', () => ({
  useParams: () => ({ id: 'plot-1' }),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/hooks/usePlots', () => ({ usePlotDetail: jest.fn() }));
jest.mock('@/components/plot-form', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/desktop-only-gate', () => ({
  DesktopOnlyGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('@/components/page-header', () => ({ __esModule: true, default: () => null }));

const renderBreadcrumb = (plotNumber: string, displayNumber: string | null) => {
  (usePlotDetail as jest.Mock).mockReturnValue({
    plot: { physicalPlot: { plotNumber, displayNumber } },
    isLoading: false,
  });
  render(<EditPlotPage />);
  return within(screen.getByRole('navigation', { name: 'パンくず' }));
};

describe('区画情報編集ページのパンくず', () => {
  it('いつもの番号が無い移行データの区画では「番号なしの区画」と出し、legacy- は見せない', () => {
    const nav = renderBreadcrumb('legacy-1234', null);

    expect(nav.getByRole('link', { name: '番号なしの区画' })).toHaveAttribute('href', '/plots/plot-1');
    expect(nav.queryByText(/legacy-/)).not.toBeInTheDocument();
  });

  it('いつもの番号があれば、それを出す', () => {
    expect(renderBreadcrumb('legacy-1234', 'A-100').getByText('A-100')).toBeInTheDocument();
  });

  it('いつもの番号が無くても、内部用でない区画番号はそのまま出す', () => {
    expect(renderBreadcrumb('A-1', null).getByText('A-1')).toBeInTheDocument();
  });
});
