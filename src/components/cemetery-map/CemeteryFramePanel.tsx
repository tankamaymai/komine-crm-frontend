'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { StatusBadge, type StatusBadgeProps } from '@/components/ui/status-badge';
import { getCemeteryMapFrame } from '@/lib/api/cemetery-map';
import { STATUS_LABELS } from '@/lib/cemetery-map/look';
import type {
  CemeteryFrameDetail,
  CemeteryFramePlot,
  CemeteryFrameStatus,
} from '@/lib/cemetery-map/types';
import { formatDate } from '@/lib/format';
import { isLegacyPlotNumber } from '@/lib/legacy-plot-display';
import { cn } from '@/lib/utils';

const BADGE_VARIANT: Record<CemeteryFrameStatus, StatusBadgeProps['variant']> = {
  contracted: 'neutral',
  reserved: 'pending',
  vacant: 'success',
  partial: 'info',
  unsellable: 'cancelled',
  unlinked: 'available',
};

function Badge({ status }: { status: CemeteryFrameStatus }) {
  return (
    <StatusBadge
      variant={BADGE_VARIANT[status]}
      className={status === 'unsellable' ? 'no-underline' : undefined}
    >
      {STATUS_LABELS[status]}
    </StatusBadge>
  );
}

function plotName(plot: CemeteryFramePlot): string {
  const number = plot.displayNumber || plot.plotNumber;
  return !number || isLegacyPlotNumber(number) ? '番号なし' : `${number}番`;
}

function PlotItem({
  plot,
  showName,
  canRegister,
}: {
  plot: CemeteryFramePlot;
  showName: boolean;
  canRegister: boolean;
}) {
  return (
    <li className="border-t border-gin py-3 first:border-t-0">
      {showName && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-semibold tabular-nums text-sumi">{plotName(plot)}</span>
          <Badge status={plot.overlayStatus} />
        </div>
      )}
      <dl className="grid grid-cols-[4rem_1fr] gap-x-3 gap-y-1 text-sm text-sumi">
        {plot.contractorName && (
          <>
            <dt className="text-hai">契約者</dt>
            <dd className="break-words">{plot.contractorName} 様</dd>
          </>
        )}
        {plot.reservationDate && (
          <>
            <dt className="text-hai">予約日</dt>
            <dd className="tabular-nums">{formatDate(plot.reservationDate)}</dd>
          </>
        )}
        <dt className="text-hai">面積</dt>
        <dd className="tabular-nums">{plot.areaSqm}㎡</dd>
      </dl>
      {plot.contractPlotId ? (
        <Link
          href={`/plots/${plot.contractPlotId}`}
          className={cn(buttonVariants({ variant: 'matsu', size: 'sm' }), 'mt-3 w-full')}
        >
          台帳を開く
        </Link>
      ) : (
        plot.overlayStatus === 'vacant' &&
        canRegister && (
          <Link
            href="/plots/new"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-3 w-full')}
          >
            新規登録へ
          </Link>
        )
      )}
    </li>
  );
}

interface CemeteryFramePanelProps {
  frameId: string;
  /** 地図の色。変わったら中身も読み直す */
  status: CemeteryFrameStatus | null;
  refreshKey: number;
  canRegister: boolean;
  onClose: () => void;
}

export function CemeteryFramePanel({
  frameId,
  status,
  refreshKey,
  canRegister,
  onClose,
}: CemeteryFramePanelProps) {
  const [result, setResult] = useState<{ frameId: string; detail: CemeteryFrameDetail | null }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    void getCemeteryMapFrame(frameId)
      .catch(() => null)
      .then((response) => {
        if (isCurrent) setResult({ frameId, detail: response?.success ? response.data : null });
      });
    return () => {
      isCurrent = false;
    };
  }, [frameId, status, refreshKey, attempt]);

  const current = result?.frameId === frameId ? result : undefined;
  const detail = current?.detail;

  return (
    <aside
      aria-label="選んだ区画"
      className="flex max-h-[45%] shrink-0 flex-col border-t border-gin bg-white md:max-h-none md:w-80 md:border-l md:border-t-0"
    >
      <div className="flex items-start justify-between gap-2 px-4 pb-2 pt-3">
        <div className="min-w-0">
          {detail && (
            <>
              <p className="text-xs text-hai">
                {detail.period} {detail.sectionTitle}
              </p>
              <h2 className="break-words font-mincho text-lg text-sumi">
                {detail.kind === 'facility'
                  ? detail.sectionTitle
                  : detail.label
                    ? `${detail.label}番`
                    : '番号なし'}
              </h2>
              <Badge status={detail.status} />
            </>
          )}
        </div>
        <button
          type="button"
          aria-label="閉じる"
          onClick={onClose}
          className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-elegant text-hai hover:bg-kinari hover:text-sumi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-matsu"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4" aria-live="polite">
        {!current && <p className="text-sm text-hai">読み込み中…</p>}
        {current && !detail && (
          <div className="space-y-3 text-sm text-beni">
            <p>区画の内容を読み込めませんでした</p>
            <Button size="sm" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              もう一度
            </Button>
          </div>
        )}
        {detail && detail.status === 'unlinked' && (
          <p className="text-sm text-hai">
            この番号は台帳の区画と結びついていません。空きかどうかは分かりません。
          </p>
        )}
        {detail && detail.status === 'unsellable' && (
          <p className="text-sm text-hai">この区画は売却できません。</p>
        )}
        {detail && detail.plots.length > 0 && (
          <ul>
            {detail.plots.map((plot) => (
              <PlotItem
                key={plot.id}
                plot={plot}
                // 1区画だけの墓所では、上の番号と状態の繰り返しになる
                showName={detail.kind === 'facility' || detail.plots.length > 1}
                canRegister={canRegister && detail.status !== 'unsellable'}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
