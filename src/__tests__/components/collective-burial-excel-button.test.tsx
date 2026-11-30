import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import CollectiveBurialListView from '@/components/collective-burial/ListView';

const getCollectiveBurialList = jest.fn();
const downloadCollectiveBurialExcel = jest.fn();

jest.mock('@/hooks/useCollectiveBurials', () => ({
  useCollectiveBurialList: () => ({
    items: [],
    pagination: { totalCount: 1, totalPages: 1, page: 1, limit: 50 },
    isLoading: false,
    error: null,
    search: jest.fn(),
    refresh: jest.fn(),
  }),
  useCollectiveBurialStats: () => ({ data: [] }),
}));

jest.mock('@/lib/api', () => ({
  getCollectiveBurialList: (...args: unknown[]) => getCollectiveBurialList(...args),
  getCollectiveBurialSettings: async () => ({ success: true, data: { releaseTiming: 'october' } }),
  updateCollectiveBurialSettings: jest.fn(),
  releaseDueCollectiveBurials: jest.fn(),
}));

jest.mock('@/lib/collective-burial-excel', () => ({
  downloadCollectiveBurialExcel: (...args: unknown[]) => downloadCollectiveBurialExcel(...args),
}));

jest.mock('@/components/page-header', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

beforeEach(() => {
  jest.clearAllMocks();
  downloadCollectiveBurialExcel.mockResolvedValue(undefined);
  getCollectiveBurialList.mockResolvedValue({
    success: true,
    data: {
      items: [{ id: 'cb-1', buriedPersons: [] }],
      pagination: { page: 1, limit: 100, totalCount: 1, totalPages: 1 },
    },
  });
});

describe('合祀一覧をエクセルで落とす', () => {
  it('検索結果の人を、100件ずつ集めてファイルにする', async () => {
    const user = userEvent.setup();
    render(<CollectiveBurialListView />);
    await user.click(await screen.findByRole('button', { name: 'エクセルで落とす' }));

    await waitFor(() => {
      expect(downloadCollectiveBurialExcel).toHaveBeenCalled();
    });
    expect(getCollectiveBurialList).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      limit: 100,
    }));
  });
});
