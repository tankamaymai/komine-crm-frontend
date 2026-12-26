/**
 * 修正画面で「触っていない値」を見分けるための部品。
 *
 * 旧システムから移した契約には、空の項目や今の書式に合わない値がある。
 * それを理由に、関係のない修正（電話番号など）まで止めないようにする。
 * 裏側にも同じ書式チェックがあるため、「通す」と「送らない」の両方が要る。
 */

import { z } from 'zod';

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 入力欄を通ると null は空文字に、数字は文字になるので、その違いは無視して比べる */
export function isSameInput(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => isSameInput(value, b[index]));
  }
  if (isFields(a) && isFields(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
      isSameInput(a[key], b[key])
    );
  }
  if (typeof (a ?? '') === 'object' || typeof (b ?? '') === 'object') return false;
  return String(a ?? '') === String(b ?? '');
}

/**
 * schema のエラーのうち、isAllowed が true のものを見逃す。
 * すべて見逃したときに返す値は toValue で決める（省略時は、もとの値のまま）
 */
function allowIssues<T extends z.ZodType>(
  schema: T,
  isAllowed: (value: unknown, path: PropertyKey[]) => boolean,
  toValue: (value: unknown, allowedIssues: z.core.$ZodIssue[]) => unknown = (value) => value
): T {
  return z.unknown().transform((value, ctx) => {
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    const { issues } = result.error;
    const rejected = issues.filter(({ path }) => !isAllowed(value, path));
    for (const { message, path } of rejected) {
      // continue: ここで打ち切らず、ほかの必須チェックのエラーも一緒に出す
      ctx.issues.push({ code: 'custom', message, path, input: value, continue: true });
    }
    return rejected.length > 0 ? value : toValue(value, issues);
  }) as unknown as T;
}

/** もとの値から変わっていなければ、ルールに合わなくても通す */
export const allowUntouched = <T extends z.ZodType>(schema: T, original: unknown): T =>
  allowIssues(schema, (value) => isSameInput(value, original));

/** もとの値から変わっていない項目だけ、ルールに合わなくても通す。もとの内容が無い（新しく足した）ときは、すべて確かめる */
export function allowUntouchedFields<T extends z.ZodObject>(
  section: T,
  original: Fields | null | undefined
): T {
  if (!original) return section;
  const isUntouched = (value: unknown, [key]: PropertyKey[]) =>
    typeof key === 'string' && isFields(value) && isSameInput(value[key], original[key]);

  return allowIssues(section, isUntouched, (value, allowedIssues) => {
    // 見逃した項目はそのまま、ほかの項目はふだんどおり変換した値（文字→数字など）で返す
    const fields = value as Fields;
    const keys = [...new Set(allowedIssues.map(({ path }) => path[0] as string))];
    const rest = section.omit(Object.fromEntries(keys.map((key) => [key, true])) as never);
    return {
      ...(rest.parse(fields) as Fields),
      ...Object.fromEntries(keys.map((key) => [key, fields[key]])),
    };
  });
}

/**
 * 一覧（家族・埋葬者・工事）用。裏側は一覧を丸ごと入れ替えるので、1人でも変えたら全員分を送る。
 * そのため、変えた一覧で見逃せるのは、触っていない人の空の氏名・続柄だけ（裏側が空でも受け取る項目）。
 */
export function allowUntouchedList<T extends z.ZodType>(
  schema: T,
  original: { id?: string }[] | undefined
): T {
  return allowIssues(schema, (value, [index, field]) => {
    if (isSameInput(value, original)) return true;
    if (field !== 'name' && field !== 'relationship') return false;
    const item = (value as { id?: string }[])[index as number];
    const originalItem = item.id ? original?.find(({ id }) => id === item.id) : undefined;
    return !!originalItem && isSameInput(item, originalItem) && isSameInput((item as Fields)[field], '');
  });
}

/** 変わった項目だけを残す。どちらかが無い（追加・削除した）ときは current をそのまま返す */
export function pickChangedFields<T>(current: T, original: T): T {
  if (!isFields(current) || !isFields(original)) return current;
  return Object.fromEntries(
    Object.entries(current).filter(([key, value]) => !isSameInput(value, original[key]))
  ) as T;
}
