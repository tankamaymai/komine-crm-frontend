/**
 * 画面は50件ずつだが、エクセルには条件に合う分を全部入れる。
 * 1ページでも失敗したら、途中までのファイルは作らない。
 */

const FAILED = 'Excelの作成に失敗しました';

type PageResponse<T> =
  | { success: true; data: { items: T[]; pagination: { totalPages: number } } }
  | { success: false; error?: { message?: string } | null };

export async function loadAllPages<T>(
  load: (page: number) => Promise<PageResponse<T>>,
): Promise<{ ok: true; items: T[] } | { ok: false; message: string }> {
  const first = await load(1);
  if (!first.success) {
    return { ok: false, message: first.error?.message || FAILED };
  }

  const items = [...first.data.items];
  const totalPages = Number.isFinite(first.data.pagination.totalPages)
    ? first.data.pagination.totalPages
    : 1;

  for (let page = 2; page <= totalPages; page += 1) {
    const next = await load(page);
    if (!next.success) {
      return { ok: false, message: next.error?.message || FAILED };
    }
    items.push(...next.data.items);
  }

  return { ok: true, items };
}
