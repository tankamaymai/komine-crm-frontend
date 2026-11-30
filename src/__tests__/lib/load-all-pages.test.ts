import { loadAllPages } from '@/lib/load-all-pages';

describe('エクセル用に全ページを集める', () => {
  it('1ページならその行だけ', async () => {
    const result = await loadAllPages(async () => ({
      success: true as const,
      data: { items: ['あ'], pagination: { totalPages: 1 } },
    }));
    expect(result).toEqual({ ok: true, items: ['あ'] });
  });

  it('2ページ目以降も順番に足す', async () => {
    const result = await loadAllPages(async (page) => ({
      success: true as const,
      data: {
        items: [page === 1 ? 'あ' : 'い'],
        pagination: { totalPages: 2 },
      },
    }));
    expect(result).toEqual({ ok: true, items: ['あ', 'い'] });
  });

  it('途中のページが失敗したら、ファイル用の行は返さない', async () => {
    const result = await loadAllPages(async (page) => {
      if (page === 1) {
        return { success: true as const, data: { items: ['あ'], pagination: { totalPages: 2 } } };
      }
      return { success: false as const, error: { message: '一覧を出せませんでした' } };
    });
    expect(result).toEqual({ ok: false, message: '一覧を出せませんでした' });
  });
});
