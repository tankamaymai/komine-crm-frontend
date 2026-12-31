/** 台帳の詳細から、霊園の地図のその場所へ行ける */
import { render, screen } from '@testing-library/react';
import PlotDetailView from '@/components/plot-detail-view';

jest.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: { role: 'viewer' } }) }));
jest.mock('@/hooks/useMasters', () => ({ useMasters: () => ({ allMasters: {} }) }));
jest.mock('@/lib/api/billings', () => ({ getBillings: jest.fn(async () => ({ success: false })) }));
jest.mock('@/lib/api/payments', () => ({ getPayments: jest.fn(async () => ({ success: false })) }));
jest.mock('@/components/billing', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/payment', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/plot-form/HistoryTab', () => ({ HistoryTab: () => null }));
jest.mock('@/components/ui/tabs', () => ({
  Tabs: () => null,
  TabsContent: () => null,
  TabsList: () => null,
  TabsTrigger: () => null,
}));
jest.mock('@/hooks/usePlots', () => ({
  usePlotDetail: () => ({
    plot: {
      id: 'contract-1',
      contractStatus: 'active',
      roles: [],
      physicalPlot: { plotNumber: '1', displayNumber: '1', areaName: '見本' },
    },
    isLoading: false,
    error: null,
    refresh: jest.fn(),
  }),
}));

it('「地図で見る」は、その契約の場所を開く。スマホでも隠さない', () => {
  render(<PlotDetailView plotId="contract-1" />);
  const link = screen.getByRole('link', { name: '地図で見る' });
  expect(link).toHaveAttribute('href', '/plot-availability?locate=contract-1');
  expect(link).not.toHaveClass('hidden');
});
