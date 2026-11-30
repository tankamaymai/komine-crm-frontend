/**
 * 合祀一覧を、画面と同じ列で Excel にする。
 * 合祀年の「*」は、請求の日が無く、埋葬日か契約日から見込んだ年。
 */
import { downloadTables } from '@/components/plot-availability/inventory-excel';
import type { CollectiveBurialListItem } from '@/lib/api/collective-burials';
import {
  calculateElapsedYears,
  calculateScheduledCollectiveBurialDate,
  findFinalBurialDate,
  resolveCountdownBaseDate,
} from '@/lib/collective-burial-rules';

type Cell = string | number;

function todayStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dayText(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return '';
  return `${match[1]}/${match[2]}/${match[3]}`;
}

function yearLabel(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})/.exec(value);
  return match ? `${match[1]}年` : '';
}

function latestBurialDate(item: CollectiveBurialListItem): string | null {
  return item.buriedPersons
    .map((person) => person.burialDate)
    .filter((date): date is string => Boolean(date))
    .sort()
    .at(-1) ?? null;
}

function collectiveYear(item: CollectiveBurialListItem): string {
  const fallback = calculateScheduledCollectiveBurialDate(
    resolveCountdownBaseDate(item.contractDate, findFinalBurialDate(item.buriedPersons)),
    item.validityPeriodYears,
  );
  if (item.billingScheduledDate) {
    const label = yearLabel(item.billingScheduledDate);
    return label;
  }
  if (!fallback || Number.isNaN(fallback.getTime())) return '';
  return `${fallback.getFullYear()}年*`;
}

export function collectiveBurialSheetRows(
  items: CollectiveBurialListItem[],
  today: Date = new Date(),
): Cell[][] {
  return items.map((item) => {
    const latest = latestBurialDate(item);
    const elapsed = calculateElapsedYears(latest, today);
    return [
      item.applicantName ?? '',
      item.applicantNameKana ?? '',
      item.areaName ?? '',
      item.displayNumber || item.plotNumber || '',
      yearLabel(item.contractDate),
      dayText(latest),
      elapsed === null ? '' : `${elapsed}年`,
      collectiveYear(item),
      item.burialCapacity,
    ];
  });
}

export function downloadCollectiveBurialExcel(
  items: CollectiveBurialListItem[],
  today?: Date,
): Promise<void> {
  return downloadTables(`合祀一覧_${todayStamp()}.xlsx`, [{
    name: '合祀一覧',
    headers: ['契約者名', 'ふりがな', '区画', '区画番号', '契約年', '納骨日', '経過年数', '合祀年', '埋葬上限'],
    rows: collectiveBurialSheetRows(items, today),
  }]);
}
