import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

const releaseDueCollectiveBurials = jest.fn();
const getCollectiveBurialSettings = jest.fn();
const refresh = jest.fn();

jest.mock('@/hooks/useCollectiveBurials', () => ({
  useCollectiveBurialList: () => ({
    items: [],
    pagination: { totalCount: 0, page: 1, limit: 50, totalPages: 0 },
    isLoading: false,
    error: null,
    search: jest.fn(),
    refresh,
  }),
  useCollectiveBurialStats: () => ({ data: [] }),
}));

jest.mock('@/lib/api', () => ({
  getCollectiveBurialSettings: () => getCollectiveBurialSettings(),
  updateCollectiveBurialSettings: jest.fn(),
  releaseDueCollectiveBurials: () => releaseDueCollectiveBurials(),
}));

jest.mock('@/components/page-header', () => ({
  __esModule: true,
  default: () => null,
}));

import CollectiveBurialListView from '@/components/collective-burial/ListView';

describe('合祀一覧の解約', () => {
  beforeEach(() => {
    releaseDueCollectiveBurials.mockReset();
    getCollectiveBurialSettings.mockReset();
    refresh.mockReset();
    getCollectiveBurialSettings.mockResolvedValue({
      success: true,
      data: { releaseTiming: 'october' },
    });
    releaseDueCollectiveBurials.mockResolvedValue({
      success: true,
      data: { released: 2 },
    });
  });

  it('画面を開いただけでは解約しない', async () => {
    render(<CollectiveBurialListView />);

    await waitFor(() => {
      expect(getCollectiveBurialSettings).toHaveBeenCalled();
    });
    expect(releaseDueCollectiveBurials).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '今年の対象を解約する' })).toBeInTheDocument();
  });

  it('確認してから解約する', async () => {
    const user = userEvent.setup();
    render(<CollectiveBurialListView />);

    await user.click(screen.getByRole('button', { name: '今年の対象を解約する' }));
    await user.click(screen.getByRole('button', { name: '解約する' }));

    await waitFor(() => {
      expect(releaseDueCollectiveBurials).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('2件の契約を解約して、区画を空にしました。')).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });
});
