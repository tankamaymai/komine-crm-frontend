'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { StatusBadge, type StatusBadgeProps } from '@/components/ui/status-badge';
import { useCemeteryFrame } from '@/hooks/useCemeteryFrame';
import type { CemeteryMapSaver } from '@/hooks/useCemeteryMapSave';
import { setFramePlots, undoFrame } from '@/lib/api/cemetery-map';
import { STATUS_LABELS } from '@/lib/cemetery-map/look';
import { frameText, plotNumberText } from '@/lib/cemetery-map/naming';
import type {
  CemeteryFrameDetail,
  CemeteryFramePlot,
  CemeteryFrameStatus,
} from '@/lib/cemetery-map/types';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CemeteryMapPanel } from './CemeteryMapPanel';
import { CemeteryMapSaveError } from './CemeteryMapSaveError';

/** 確かめてから送る操作。聞いた時点の内容で送る */
interface Question {
  title: string;
  description: string;
  confirmLabel: string;
  send: Parameters<CemeteryMapSaver['save']>[0];
  message: string;
}

const AFTER_UNLINK =
  '番号の合う枠があれば自動でそこへつながり、無ければ「場所が未登録の区画」に入ります。契約や台帳の内容は変わりません。';

const undoQuestion = ({ id, undo, updatedAt }: CemeteryFrameDetail): Question => {
  const send = () => undoFrame(id, updatedAt);
  return undo === 'split'
    ? {
        title: '分ける前に戻しますか？',
        description:
          'いっしょに分けた枠もまとめて、分ける前の1つの枠に戻します。契約や台帳の内容は変わりません。',
        confirmLabel: '分ける前に戻す',
        send,
        message: '分ける前の枠に戻しました',
      }
    : {
        title: '足した枠を消しますか？',
        description: `この枠を地図から消します。つながっていた区画は、${AFTER_UNLINK}`,
        confirmLabel: '枠を消す',
        send,
        message: '足した枠を消しました',
      };
};

const unlinkQuestion = (detail: CemeteryFrameDetail, plot: CemeteryFramePlot): Question => {
  const name = plotNumberText(plot);
  return {
    title: `${name}のつなぎを外しますか？`,
    description: `${name}をこの枠から外します。${AFTER_UNLINK}`,
    confirmLabel: '外す',
    send: () =>
      setFramePlots(detail.id, {
        updatedAt: detail.updatedAt,
        physicalPlotIds: detail.plots.filter(({ id }) => id !== plot.id).map(({ id }) => id),
      }),
    message: `${name}のつなぎを外しました`,
  };
};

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

function PlotItem({
  plot,
  showName,
  canRegister,
  onPrint,
  onMove,
  onUnlink,
}: {
  plot: CemeteryFramePlot;
  showName: boolean;
  canRegister: boolean;
  onPrint: (contractPlotId: string) => void;
  /** null = 見るだけの人 */
  onMove: ((plot: CemeteryFramePlot) => void) | null;
  /** null = 外せない（自動でつながっている、見るだけの人、読み直している途中） */
  onUnlink: ((plot: CemeteryFramePlot) => void) | null;
}) {
  const { contractPlotId } = plot;
  return (
    <li className="border-t border-gin py-3 first:border-t-0">
      {showName && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-semibold tabular-nums text-sumi">{plotNumberText(plot)}</span>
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
      {contractPlotId ? (
        <div className="mt-3 flex gap-2">
          <Link
            href={`/plots/${contractPlotId}`}
            className={cn(buttonVariants({ variant: 'matsu', size: 'sm' }), 'flex-1')}
          >
            台帳を開く
          </Link>
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onClick={() => onPrint(contractPlotId)}
          >
            案内を印刷
          </Button>
        </div>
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
      {onMove && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="ghost" className="flex-1" onClick={() => onMove(plot)}>
            場所を変える
          </Button>
          {onUnlink && (
            <Button size="sm" variant="ghost" className="flex-1" onClick={() => onUnlink(plot)}>
              つなぎを外す
            </Button>
          )}
        </div>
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
  /** この契約のお墓の「ご案内」を印刷したい */
  onPrint: (contractPlotId: string) => void;
  /** この区画の場所を決め直したい */
  onMove: (plot: CemeteryFramePlot) => void;
  saver: CemeteryMapSaver;
  onSplit: (detail: CemeteryFrameDetail) => void;
  onReread: () => void;
  onClose: () => void;
}

export function CemeteryFramePanel({
  frameId,
  status,
  refreshKey,
  canRegister,
  onPrint,
  onMove,
  saver,
  onSplit,
  onReread,
  onClose,
}: CemeteryFramePanelProps) {
  const { detail, isFresh, hasFailed, retry } = useCemeteryFrame(
    frameId,
    `${status}:${refreshKey}`
  );
  const [question, setQuestion] = useState<Question | null>(null);
  const canSave = isFresh && !saver.isSaving;
  const toCheck = detail?.plots.filter((plot) => plot.needsCheck) ?? [];

  const confirmPlace = ({ id, updatedAt, plots }: CemeteryFrameDetail) =>
    saver.save(
      () => setFramePlots(id, { updatedAt, physicalPlotIds: plots.map((plot) => plot.id) }),
      'この場所で合っていると記録しました'
    );

  return (
    <CemeteryMapPanel
      label="選んだ区画"
      onClose={onClose}
      heading={
        detail && (
          <>
            <p className="text-xs text-hai">
              {detail.period} {detail.sectionTitle}
            </p>
            <h2 className="break-words font-mincho text-lg text-sumi">
              {detail.kind === 'facility' ? detail.sectionTitle : frameText(detail)}
            </h2>
            <Badge status={detail.status} />
          </>
        )
      }
    >
      {!detail && !hasFailed && <p className="text-sm text-hai">読み込み中…</p>}
      {hasFailed && (
        <div className="space-y-3 text-sm text-beni">
          <p>区画の内容を読み込めませんでした</p>
          <Button size="sm" variant="outline" onClick={retry}>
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
      <CemeteryMapSaveError error={saver.error} onReread={onReread} />
      {detail && toCheck.length > 0 && (
        <div className="space-y-2 rounded-elegant border border-kohaku p-3 text-sm text-sumi">
          <p>
            {toCheck.map(plotNumberText).join('・')}
            は、場所を決めた後に、台帳の番号か区が変わりました。この場所で合っているか確かめてください。
          </p>
          {canRegister && (
            <Button
              size="sm"
              variant="outline"
              disabled={!canSave}
              onClick={() => confirmPlace(detail)}
            >
              この場所で合っている
            </Button>
          )}
        </div>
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
              onPrint={onPrint}
              onMove={canRegister ? onMove : null}
              onUnlink={
                canSave && plot.linkSource === 'staff'
                  ? () => setQuestion(unlinkQuestion(detail, plot))
                  : null
              }
            />
          ))}
        </ul>
      )}
      {detail && canRegister && detail.kind === 'grave' && (
        <div className="mt-3 flex flex-col gap-2 border-t border-gin pt-3">
          <Button size="sm" variant="outline" disabled={!canSave} onClick={() => onSplit(detail)}>
            区画を分ける
          </Button>
          {detail.undo && (
            <Button
              size="sm"
              variant="outline"
              disabled={!canSave}
              onClick={() => setQuestion(undoQuestion(detail))}
            >
              {detail.undo === 'split' ? '分ける前に戻す' : '足した枠を消す'}
            </Button>
          )}
        </div>
      )}
      {question && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setQuestion(null)}
          title={question.title}
          description={question.description}
          confirmLabel={question.confirmLabel}
          cancelLabel="やめる"
          onConfirm={() => saver.save(question.send, question.message)}
        />
      )}
    </CemeteryMapPanel>
  );
}
