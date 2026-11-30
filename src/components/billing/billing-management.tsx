'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Billing,
  BillingCategory,
  BillingRecordStatus,
  CreateBillingRequest,
  UpdateBillingRequest,
  ListBillingsQuery,
  BillingSummaryQuery,
  BillingSummaryResponse,
} from '@komine/types';
import {
  getBillings,
  getBillingSummary,
  createBilling as apiCreate,
  updateBilling as apiUpdate,
  deleteBilling as apiDelete,
  deletePrepaidBilling,
  BILLING_CATEGORY_LABELS,
  BILLING_RECORD_STATUS_LABELS,
} from '@/lib/api/billings';
import { showSuccess, showApiError, showError } from '@/lib/toast';
import { useHasPermission } from '@/hooks';
import PageHeader from '@/components/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { downloadBillingExcel } from '@/lib/billing-lists-excel';
import { loadAllPages } from '@/lib/load-all-pages';
import { BillingListTable } from './billing-list-table';
import { BillingFormDialog } from './billing-form-dialog';
import { BillingDetailDialog } from './billing-detail-dialog';
import { PrepaidBillingDialog } from './prepaid-billing-dialog';

const PAGE_SIZE = 50;

const formatYen = (n: number): string => `¥${n.toLocaleString('ja-JP')}`;

export interface BillingManagementProps {
  /** 区画コンテキストで埋め込む場合の絞り込み */
  contractPlotId?: string;
  /** 区画コンテキストでの請求作成時の顧客プリセット */
  customerId?: string;
  /** ページヘッダを表示するか（埋め込み時は false） */
  showHeader?: boolean;
  /** 一覧が空のときに表示する文脈付き空状態（#171）。未指定時は既定メッセージ */
  emptyState?: ReactNode;
}

export default function BillingManagement({
  contractPlotId,
  customerId,
  showHeader = true,
  emptyState,
}: BillingManagementProps) {
  const [items, setItems] = useState<Billing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<BillingCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<BillingRecordStatus | 'all'>('all');

  const [showFormDialog, setShowFormDialog] = useState(false);
  const [editing, setEditing] = useState<Billing | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [detailId, setDetailId] = useState<string | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<Billing | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [showPrepaidDialog, setShowPrepaidDialog] = useState(false);

  const [showCancelPrepaidConfirm, setShowCancelPrepaidConfirm] = useState(false);
  const [cancelPrepaidTarget, setCancelPrepaidTarget] = useState<Billing | null>(null);
  const [isCancellingPrepaid, setIsCancellingPrepaid] = useState(false);

  const canCancelPrepaid = useHasPermission(['manager', 'admin']);
  const [isExcelDownloading, setIsExcelDownloading] = useState(false);
  const [excelError, setExcelError] = useState<string | null>(null);

  const handleExcel = async () => {
    setIsExcelDownloading(true);
    setExcelError(null);
    try {
      const result = await loadAllPages((page) => getBillings({
        page,
        limit: 100,
        contractPlotId,
        category: categoryFilter === 'all' ? undefined : categoryFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
      }));
      if (!result.ok) {
        setExcelError(result.message);
        return;
      }
      await downloadBillingExcel(result.items);
    } catch {
      setExcelError('Excelの作成に失敗しました');
    } finally {
      setIsExcelDownloading(false);
    }
  };

  const fetchList = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    const query: ListBillingsQuery = {
      page,
      limit: PAGE_SIZE,
      contractPlotId,
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      status: statusFilter === 'all' ? undefined : statusFilter,
    };
    try {
      const res = await getBillings(query);
      if (res.success) {
        setItems(res.data.items);
        setTotal(res.data.pagination.totalCount);
      } else {
        setError(res.error.message);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込みに失敗しました');
    } finally {
      setIsLoading(false);
    }
  }, [page, contractPlotId, categoryFilter, statusFilter]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // 上部 StatCard（請求総額/入金済/未入金/延滞件数）はサーバ全件集計を使う。
  // items はページ分（PAGE_SIZE=50件）しか無く、reduce で出すと50件超で
  // ページごとに数値が変わり全件総額と誤読される（#225）
  const [summary, setSummary] = useState<BillingSummaryResponse | null>(null);
  // 世代カウンタ: フィルタ連続変更時の古いレスポンス上書きを防ぐ（#231）
  const summaryGenRef = useRef(0);

  const fetchSummary = useCallback(async () => {
    const myGen = ++summaryGenRef.current;
    const query: BillingSummaryQuery = {
      contractPlotId,
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      status: statusFilter === 'all' ? undefined : statusFilter,
    };
    try {
      const res = await getBillingSummary(query);
      if (myGen !== summaryGenRef.current) return;
      if (res.success) {
        setSummary(res.data);
      }
      // 失敗時は前回値を保持（エラー表示は一覧側に任せる）
    } catch {
      // サマリーは補助情報のため握りつぶす（一覧側のエラー表示に任せる）
    }
  }, [contractPlotId, categoryFilter, statusFilter]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  const handleSubmit = async (data: CreateBillingRequest | UpdateBillingRequest) => {
    setIsSaving(true);
    try {
      if (editing) {
        const res = await apiUpdate(editing.id, data as UpdateBillingRequest);
        if (res.success) {
          showSuccess('請求を更新しました');
          setShowFormDialog(false);
          await Promise.all([fetchList(), fetchSummary()]);
        } else {
          showApiError('請求の更新', res.error?.message, res.error?.details);
        }
      } else {
        const res = await apiCreate(data as CreateBillingRequest);
        if (res.success) {
          showSuccess('請求を登録しました');
          setShowFormDialog(false);
          await Promise.all([fetchList(), fetchSummary()]);
        } else {
          showApiError('請求の登録', res.error?.message, res.error?.details);
        }
      }
    } catch (e) {
      showError(e instanceof Error ? e.message : 'エラーが発生しました');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingTarget) return;
    setIsDeleting(true);
    try {
      const res = await apiDelete(deletingTarget.id);
      if (res.success) {
        showSuccess('請求を削除しました');
        setShowDeleteConfirm(false);
        setDeletingTarget(null);
        await Promise.all([fetchList(), fetchSummary()]);
      } else {
        showApiError('請求の削除', res.error?.message, res.error?.details);
      }
    } catch (e) {
      showError(e instanceof Error ? e.message : 'エラーが発生しました');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCancelPrepaid = async () => {
    const batchId = cancelPrepaidTarget?.prepaidBatchId;
    if (!batchId) return;
    setIsCancellingPrepaid(true);
    try {
      const res = await deletePrepaidBilling(batchId);
      if (res.success) {
        showSuccess(res.data.message);
        setShowCancelPrepaidConfirm(false);
        setCancelPrepaidTarget(null);
        await Promise.all([fetchList(), fetchSummary()]);
      } else {
        showApiError('前受金の取り消し', res.error?.message, res.error?.details);
      }
    } catch (e) {
      showError(e instanceof Error ? e.message : 'エラーが発生しました');
    } finally {
      setIsCancellingPrepaid(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-shiro">
      {showHeader && (
        <PageHeader
          title="請求管理"
          subtitle="請求情報の一覧・登録・編集・削除"
          theme="matsu"
          icon={
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          }
        />
      )}

      <div className="flex-1 overflow-auto">
        <div className="flex items-center justify-end gap-2 px-3 md:px-6 py-3 border-b border-gin bg-kinari">
          <button
            type="button"
            onClick={() => { void handleExcel(); }}
            disabled={isExcelDownloading || total === 0}
            className="inline-flex items-center justify-center border border-matsu text-matsu hover:bg-matsu-50 rounded-elegant px-3 py-1.5 text-sm font-medium disabled:opacity-50"
          >
            {isExcelDownloading ? '作成中...' : 'エクセルで落とす'}
          </button>
          {excelError && <span className="text-sm text-beni">{excelError}</span>}
          {contractPlotId && (
            <button
              onClick={() => setShowPrepaidDialog(true)}
              className="inline-flex items-center border border-matsu text-matsu hover:bg-matsu-50 rounded-elegant px-3 py-1.5 text-sm font-medium"
            >
              前受金を一括登録
            </button>
          )}
          <button
            onClick={() => {
              setEditing(null);
              setShowFormDialog(true);
            }}
            className="inline-flex items-center bg-matsu text-white hover:bg-matsu-dark rounded-elegant px-3 py-1.5 shadow-elegant-sm text-sm font-medium"
          >
            <svg className="w-4 h-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            新規登録
          </button>
        </div>

        {showHeader && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 px-3 md:px-6 py-4">
            {/* サーバ全件集計（#225）。取得前は '--' を表示し、ページ分の合計は出さない */}
            <StatCard label="請求総額" value={summary ? formatYen(summary.totalAmount) : '--'} theme="sumi" />
            <StatCard label="入金済" value={summary ? formatYen(summary.paidAmount) : '--'} theme="matsu" />
            <StatCard label="未入金" value={summary ? formatYen(summary.unpaidAmount) : '--'} theme="kohaku" />
            <StatCard label="延滞件数" value={summary ? summary.overdueCount : '--'} theme="beni" />
          </div>
        )}

        <div className="mx-3 md:mx-6 mb-4 bg-white border border-gin rounded-elegant-lg shadow-elegant-sm p-3 md:p-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <div className="flex items-center gap-2">
              <label className="text-sm text-hai whitespace-nowrap">料金区分:</label>
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as BillingCategory | 'all');
                  setPage(1);
                }}
                className="px-3 py-2 border border-gin rounded-elegant text-sm text-sumi bg-white focus:outline-none focus:ring-2 focus:ring-matsu"
              >
                <option value="all">すべて</option>
                {(Object.values(BillingCategory) as BillingCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {BILLING_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-hai whitespace-nowrap">ステータス:</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as BillingRecordStatus | 'all');
                  setPage(1);
                }}
                className="px-3 py-2 border border-gin rounded-elegant text-sm text-sumi bg-white focus:outline-none focus:ring-2 focus:ring-matsu"
              >
                <option value="all">すべて</option>
                {(Object.values(BillingRecordStatus) as BillingRecordStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {BILLING_RECORD_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-sm text-hai sm:ml-auto">{total} 件</p>
          </div>
        </div>

        {error && (
          <div className="mx-3 md:mx-6 mb-4 p-4 bg-beni-50 border border-beni-200 text-beni rounded-elegant-lg flex items-center justify-between">
            <span>{error}</span>
            <button
              onClick={fetchList}
              className="border border-beni text-beni hover:bg-beni-100 rounded-elegant px-3 py-1.5 text-sm font-medium ml-4"
            >
              再試行
            </button>
          </div>
        )}

        <div className="mx-3 md:mx-6 mb-6 bg-white border border-gin rounded-elegant-lg shadow-elegant-sm overflow-hidden">
          <BillingListTable
            items={items}
            isLoading={isLoading}
            hidePlotColumns={Boolean(contractPlotId)}
            emptyState={emptyState}
            onView={(b) => setDetailId(b.id)}
            onEdit={(b) => {
              setEditing(b);
              setShowFormDialog(true);
            }}
            onDelete={(b) => {
              setDeletingTarget(b);
              setShowDeleteConfirm(true);
            }}
            onCancelPrepaid={
              canCancelPrepaid
                ? (b) => {
                    setCancelPrepaidTarget(b);
                    setShowCancelPrepaidConfirm(true);
                  }
                : undefined
            }
          />

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gin bg-kinari">
              <p className="text-sm text-hai">
                {page} / {totalPages} ページ
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="border border-gin text-sumi hover:bg-white rounded-elegant px-3 py-1 text-sm disabled:opacity-50"
                >
                  前へ
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="border border-gin text-sumi hover:bg-white rounded-elegant px-3 py-1 text-sm disabled:opacity-50"
                >
                  次へ
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <BillingFormDialog
        open={showFormDialog}
        editing={editing}
        presetContractPlotId={contractPlotId}
        presetCustomerId={customerId}
        onClose={() => setShowFormDialog(false)}
        onSubmit={handleSubmit}
        isSubmitting={isSaving}
      />

      {contractPlotId && (
        <PrepaidBillingDialog
          open={showPrepaidDialog}
          contractPlotId={contractPlotId}
          onClose={() => setShowPrepaidDialog(false)}
          onCreated={() => {
            setShowPrepaidDialog(false);
            void fetchList();
            void fetchSummary();
          }}
        />
      )}

      <BillingDetailDialog
        open={detailId !== null}
        billingId={detailId}
        onClose={() => setDetailId(null)}
      />

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={(o) => {
          setShowDeleteConfirm(o);
          if (!o) setDeletingTarget(null);
        }}
        title="請求の削除"
        description={`この請求を削除しますか？紐付く入金は保持され、請求との紐付けは外れます。${
          isDeleting ? '\n削除中...' : ''
        }`}
        confirmLabel="削除"
        variant="destructive"
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={showCancelPrepaidConfirm}
        onOpenChange={(o) => {
          setShowCancelPrepaidConfirm(o);
          if (!o) setCancelPrepaidTarget(null);
        }}
        title="前受金の取り消し"
        description={`同じ前受で作った請求と入金をまとめて取り消します。この操作は取り消せません。${
          isCancellingPrepaid ? '\n取り消し中...' : ''
        }`}
        confirmLabel="取り消す"
        variant="destructive"
        onConfirm={handleCancelPrepaid}
      />
    </div>
  );
}
