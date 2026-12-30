/**
 * 請求 (Billing) API
 *
 * バックエンド `/api/v1/billings` への CRUD クライアント。
 * 型は @komine/types から直接利用する。
 */

import {
  Billing,
  BillingDetailResponse,
  BillingsListResponse,
  CreateBillingRequest,
  UpdateBillingRequest,
  ListBillingsQuery,
  DeleteBillingResponse,
  BillingSummaryQuery,
  BillingSummaryResponse,
  BillingCategory,
  BillingRecordStatus,
  PrepaidBillingPreviewRequest,
  PrepaidBillingPreviewResponse,
  CreatePrepaidBillingRequest,
  CreatePrepaidBillingResponse,
  DeletePrepaidBillingResponse,
  ListUnpaidBillingsQuery,
  UnpaidBillingsResponse,
  ListUncollectedBillingsQuery,
  UncollectedBillingsResponse,
} from '@komine/types';
import { apiDelete, apiGet, apiPost, apiPut } from './client';
import { ApiResponse } from './types';

const BASE = '/billings';

const queryToParams = (
  q?: ListBillingsQuery
): Record<string, string | number | undefined> | undefined => {
  if (!q) return undefined;
  return {
    page: q.page,
    limit: q.limit,
    contractPlotId: q.contractPlotId,
    customerId: q.customerId,
    category: q.category,
    status: q.status,
    billingDateFrom: q.billingDateFrom,
    billingDateTo: q.billingDateTo,
    sortBy: q.sortBy,
    sortOrder: q.sortOrder,
  };
};

export function getBillings(
  query?: ListBillingsQuery
): Promise<ApiResponse<BillingsListResponse>> {
  return apiGet<BillingsListResponse>(BASE, queryToParams(query));
}

/**
 * 請求サマリー集計取得（フィルタ一致の全件集計）
 *
 * 一覧はページネーションされるため、StatCard の合計をページ分の reduce で
 * 出すと誤読される（#225）。サーバ集計の本 API を使うこと。
 */
export function getBillingSummary(
  query?: BillingSummaryQuery
): Promise<ApiResponse<BillingSummaryResponse>> {
  return apiGet<BillingSummaryResponse>(`${BASE}/summary`, {
    contractPlotId: query?.contractPlotId,
    customerId: query?.customerId,
    category: query?.category,
    status: query?.status,
    billingDateFrom: query?.billingDateFrom,
    billingDateTo: query?.billingDateTo,
  });
}

export function getBillingById(id: string): Promise<ApiResponse<BillingDetailResponse>> {
  return apiGet<BillingDetailResponse>(`${BASE}/${id}`);
}

export function createBilling(data: CreateBillingRequest): Promise<ApiResponse<Billing>> {
  return apiPost<Billing>(BASE, data);
}

export function updateBilling(
  id: string,
  data: UpdateBillingRequest
): Promise<ApiResponse<Billing>> {
  return apiPut<Billing>(`${BASE}/${id}`, data);
}

export function deleteBilling(id: string): Promise<ApiResponse<DeleteBillingResponse>> {
  return apiDelete<DeleteBillingResponse>(`${BASE}/${id}`);
}

/**
 * 前受金の内訳プレビュー（#6）
 *
 * 登録前に年ごとの割当額と重複年を確認するための API。DB は変更されない。
 */
export function previewPrepaidBilling(
  body: PrepaidBillingPreviewRequest
): Promise<ApiResponse<PrepaidBillingPreviewResponse>> {
  return apiPost<PrepaidBillingPreviewResponse>(`${BASE}/prepaid/preview`, body);
}

/** 前受金の一括登録（年数分の請求と入金を作成） */
export function createPrepaidBilling(
  body: CreatePrepaidBillingRequest
): Promise<ApiResponse<CreatePrepaidBillingResponse>> {
  return apiPost<CreatePrepaidBillingResponse>(`${BASE}/prepaid`, body);
}

/** 前受金の一括取り消し（同じ登録単位の請求と入金をまとめて削除） */
export function deletePrepaidBilling(
  batchId: string
): Promise<ApiResponse<DeletePrepaidBillingResponse>> {
  return apiDelete<DeletePrepaidBillingResponse>(`${BASE}/prepaid/${batchId}`);
}

/** 窓口入金用: 名前・区画から未払い請求を探す */
export function getUnpaidBillings(
  query: ListUnpaidBillingsQuery
): Promise<ApiResponse<UnpaidBillingsResponse>> {
  return apiGet<UnpaidBillingsResponse>(`${BASE}/unpaid`, {
    q: query.q,
    year: query.year,
    category: query.category,
  });
}

/** 未収金一覧用: 護持費の未払い請求を全員分探す（名前は空でよい） */
export function getUncollectedBillings(
  query: ListUncollectedBillingsQuery = {}
): Promise<ApiResponse<UncollectedBillingsResponse>> {
  return apiGet<UncollectedBillingsResponse>(`${BASE}/uncollected`, {
    q: query.q,
    year: query.year,
    page: query.page,
    limit: query.limit,
  });
}

export interface MonthBillingResult {
  year: number;
  month: number;
  apply: boolean;
  /** 新しく作る（作った）人数 */
  created: number;
  /** その年の請求がすでにある人数 */
  skippedExisting: number;
  /** 5年・10年まとめて払う人。この操作では作らない */
  skippedPrepaid: number;
  /** 永代（一度だけ払う人）。この操作では作らない */
  skippedPerpetual: number;
  skippedNoAmount: number;
  skippedNoCustomer: number;
  needsReview: number;
}

/** 選んだ年・月の管理料請求をまとめて作る。apply=false は人数だけ見る。 */
export function generateMonthBilling(input: {
  year: number;
  month: number;
  apply: boolean;
}): Promise<ApiResponse<MonthBillingResult>> {
  return apiPost<MonthBillingResult>('/billings/management-fee/generate', input, 180_000);
}

// ===== ラベル定義（UI 表示用） =====

export const BILLING_CATEGORY_LABELS: Record<BillingCategory, string> = {
  usage_fee: '使用料',
  management_fee: '管理料',
  collective_fee: '合祀料金',
  construction_fee: '工事料金',
  gravestone_fee: '墓石代',
  other: 'その他',
};

export const BILLING_RECORD_STATUS_LABELS: Record<BillingRecordStatus, string> = {
  pending: '請求前',
  billed: '請求済',
  partial_paid: '一部入金',
  paid: '全額入金',
  overdue: '延滞',
  terminated: '解約済',
  written_off: '貸倒',
};
