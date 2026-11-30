/**
 * 未収金・窓口入金・墓ごとの請求と入金を、画面と同じ列で Excel にする。
 */
import type { Billing, Payment, UnpaidBillingItem } from '@komine/types';
import { BILLING_CATEGORY_LABELS, BILLING_RECORD_STATUS_LABELS } from '@/lib/api/billings';
import { downloadTables } from '@/components/plot-availability/inventory-excel';
import { formatFeeType } from '@/lib/legacy-sentinels';

function todayStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function plotLabel(item: UnpaidBillingItem): string {
  return item.displayNumber ?? item.plotNumber ?? '';
}

function promiseDate(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return '';
  return `${match[1]}/${match[2]}/${match[3]}`;
}

function dayText(value: string | null | undefined): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return '';
  return `${match[1]}/${match[2]}/${match[3]}`;
}

export function uncollectedSheetRows(items: UnpaidBillingItem[]) {
  return items.map((item) => [
    item.contractorName ?? '',
    plotLabel(item),
    item.year ?? '',
    item.remainingAmount,
    promiseDate(item.nextPaymentDate),
  ]);
}

export function cashierSheetRows(items: UnpaidBillingItem[]) {
  return items.map((item) => [
    item.contractorName ?? '',
    item.buriedPersonName ?? '',
    plotLabel(item),
    BILLING_CATEGORY_LABELS[item.category],
    item.year ?? '',
    item.remainingAmount,
  ]);
}

export function downloadUncollectedExcel(items: UnpaidBillingItem[]): Promise<void> {
  return downloadTables(`未収金一覧_${todayStamp()}.xlsx`, [{
    name: '未収金一覧',
    headers: ['契約者', '区画', '年', '残額', '次に払う日'],
    rows: uncollectedSheetRows(items),
  }]);
}

export function downloadCashierExcel(items: UnpaidBillingItem[]): Promise<void> {
  return downloadTables(`窓口入金_${todayStamp()}.xlsx`, [{
    name: '窓口入金',
    headers: ['名前', '故人', '区画', '種類', '年', '残額'],
    rows: cashierSheetRows(items),
  }]);
}

export function billingSheetRows(items: Billing[]) {
  return items.map((item) => [
    BILLING_CATEGORY_LABELS[item.category],
    item.customer?.name ?? '',
    item.amount,
    item.paidAmount,
    dayText(item.billingDate),
    BILLING_RECORD_STATUS_LABELS[item.status],
  ]);
}

function paymentDay(item: Payment): string {
  if (item.paymentDate) return dayText(item.paymentDate);
  if (item.scheduledDate) return `${dayText(item.scheduledDate)} 予定`;
  return '';
}

function paymentLink(item: Payment): string {
  if (!item.billing) return '孤児入金';
  return `請求紐付 (${BILLING_CATEGORY_LABELS[item.billing.category]})`;
}

export function paymentSheetRows(items: Payment[]) {
  return items.map((item) => [
    paymentDay(item),
    item.paymentAmount,
    paymentLink(item),
    item.customer?.name ?? '',
    formatFeeType(item.feeType),
    item.staffInCharge ?? '',
  ]);
}

export function downloadBillingExcel(items: Billing[]): Promise<void> {
  return downloadTables(`請求_${todayStamp()}.xlsx`, [{
    name: '請求',
    headers: ['種類', '顧客', '金額', '入金済', '請求日', '状態'],
    rows: billingSheetRows(items),
  }]);
}

export function downloadPaymentExcel(items: Payment[]): Promise<void> {
  return downloadTables(`入金_${todayStamp()}.xlsx`, [{
    name: '入金',
    headers: ['入金日', '金額', 'どの請求か', '顧客', '料金の種類', '担当'],
    rows: paymentSheetRows(items),
  }]);
}
