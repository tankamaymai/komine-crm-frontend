import { labelBox, splitQuad } from './geometry';
import { plotNumberOf } from './naming';
import type { CemeteryFrameDetail, MapPoint } from './types';

/** 1つの枠を分けている途中の内容 */
export interface SplitDraft {
  axis: 'width' | 'height';
  /** 分けた枠に書く番号。左から、または上から */
  labels: string[];
  /** 区画がどの枠に入るか。まだ決めていない時は null */
  partOf: Record<string, number | null>;
}

const keyOf = (number: string) => number.normalize('NFKC').toUpperCase().replace(/\s/g, '');

/** 「A-6・7」を「A-6」「A-7」にする */
function numbersIn(label: string): string[] {
  let prefix = '';
  return label
    .split(/[、,，・･.．]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const own = /^(\D+)\d/.exec(part)?.[1];
      if (own) prefix = own;
      return own || !/^\d/.test(part) ? part : prefix + part;
    });
}

/** 番号の付け方と区画の行き先の、最初の案 */
export function suggestSplit(
  detail: CemeteryFrameDetail,
  count: number
): Pick<SplitDraft, 'labels' | 'partOf'> {
  const fromLabel = numbersIn(detail.label ?? '');
  const fromPlots = detail.plots
    .map(plotNumberOf)
    .sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
  const canUsePlots =
    fromPlots.length === count &&
    fromPlots.every(Boolean) &&
    new Set(fromPlots.map(keyOf)).size === count;

  let labels: string[];
  if (fromLabel.length === count) labels = fromLabel;
  else if (canUsePlots) labels = fromPlots;
  else labels = Array.from({ length: count }, (_, i) => (i === 0 ? (detail.label ?? '') : ''));

  const keys = labels.map(keyOf);
  const partOf = Object.fromEntries(
    detail.plots.map((plot) => {
      const number = keyOf(plotNumberOf(plot));
      const index = number ? keys.indexOf(number) : -1;
      return [plot.id, index >= 0 ? index : null];
    })
  );
  return { labels, partOf };
}

/** 番号を読む向きで見て、長い方の辺 */
export function longerSide(corners: MapPoint[]): SplitDraft['axis'] {
  const { w, h } = labelBox(corners);
  return w >= h ? 'width' : 'height';
}

/** 分けた後の枠の形と番号 */
export const splitParts = (corners: MapPoint[], { axis, labels }: SplitDraft) =>
  splitQuad(corners, labels.length, axis).map((part, index) => ({
    corners: part,
    label: labels[index]!.trim(),
  }));

/** 「左から1つめ」 */
export const partName = (axis: SplitDraft['axis'], index: number): string =>
  `${axis === 'width' ? '左' : '上'}から${index + 1}つめ`;
