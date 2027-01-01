'use client';

import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { useUnplacedPlots } from '@/hooks/useUnplacedPlots';
import { areaText, plotNumberText } from '@/lib/cemetery-map/naming';
import { STATUS_LABELS } from '@/lib/cemetery-map/look';
import type { UnplacedPlot } from '@/lib/cemetery-map/types';
import { cn } from '@/lib/utils';
import { CemeteryMapPanel } from './CemeteryMapPanel';

/** 一覧の見せ方。1件決めて戻って来た時も続きから見られるよう、親が持つ */
export interface UnplacedListView {
  openKey: string | null;
  showsVacant: boolean;
}

const isVacant = (plot: UnplacedPlot) => plot.status === 'vacant';

function PlotSummary({ plot }: { plot: UnplacedPlot }) {
  return (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="font-semibold tabular-nums">{plotNumberText(plot)}</span>
        {plot.status !== 'contracted' && (
          <StatusBadge variant={isVacant(plot) ? 'success' : 'pending'}>
            {STATUS_LABELS[plot.status]}
          </StatusBadge>
        )}
      </span>
      {plot.contractorName && <span className="block break-words">{plot.contractorName} 様</span>}
      {plot.reason === 'check' && (
        <span className="block text-kohaku-dark">番号か区が変わりました。場所を確かめてください</span>
      )}
    </>
  );
}

interface UnplacedPlotsPanelProps {
  version: number;
  view: UnplacedListView;
  onViewChange: (view: UnplacedListView) => void;
  /** null = 見るだけの人 */
  onPick: ((plot: UnplacedPlot, sectionKey: string | null) => void) | null;
  onClose: () => void;
}

/** 場所が未登録の区画の一覧 */
export function UnplacedPlotsPanel({
  version,
  view,
  onViewChange,
  onPick,
  onClose,
}: UnplacedPlotsPanelProps) {
  const { groups, hasFailed, retry } = useUnplacedPlots(version);
  const vacantCount = groups?.flatMap((group) => group.plots).filter(isVacant).length ?? 0;
  const shown =
    groups
      ?.map((group) => ({
        ...group,
        plots: group.plots.filter((plot) => view.showsVacant || !isVacant(plot)),
      }))
      .filter((group) => group.plots.length > 0) ?? [];

  return (
    <CemeteryMapPanel
      label="場所が未登録の区画"
      onClose={onClose}
      heading={<h2 className="font-mincho text-lg text-sumi">場所が未登録の区画</h2>}
    >
      {!groups && !hasFailed && <p className="text-sm text-hai">一覧を読み込み中…</p>}
      {hasFailed && (
        <div role="alert" className="space-y-3 text-sm text-beni">
          <p>一覧を読み込めませんでした</p>
          <Button size="sm" variant="outline" onClick={retry}>
            もう一度
          </Button>
        </div>
      )}
      {groups && (
        <div className="space-y-3 text-sm text-sumi">
          {onPick && shown.length > 0 && (
            <p className="text-hai">区画を選ぶと、地図で場所を決められます。</p>
          )}
          {vacantCount > 0 && (
            <label className="flex min-h-[44px] items-center gap-2 md:min-h-0">
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 accent-matsu"
                checked={view.showsVacant}
                onChange={(event) => onViewChange({ ...view, showsVacant: event.target.checked })}
              />
              空き区画も出す（{vacantCount}件）
            </label>
          )}
          {shown.length === 0 && <p>契約中と予約の区画は、すべて地図に場所があります。</p>}
          <ul className="divide-y divide-gin border-y border-gin">
            {shown.map((group) => {
              const isOpen = view.openKey === group.key;
              return (
                <li key={group.key}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => onViewChange({ ...view, openKey: isOpen ? null : group.key })}
                    className="flex min-h-[44px] w-full items-center gap-2 py-2 text-left hover:bg-kinari focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-matsu"
                  >
                    <span className="min-w-0 flex-1 break-words">
                      {group.period && <span className="text-xs text-hai">{group.period} </span>}
                      {areaText(group.title)}
                    </span>
                    <span className="tabular-nums text-hai">{group.plots.length}件</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn('h-4 w-4 shrink-0 text-hai', isOpen && 'rotate-180')}
                    />
                  </button>
                  {isOpen && (
                    <ul className="pb-2">
                      {group.plots.map((plot) => (
                        <li key={plot.physicalPlotId}>
                          {onPick ? (
                            <button
                              type="button"
                              onClick={() => onPick(plot, group.sectionKey)}
                              className="min-h-[44px] w-full rounded-elegant px-3 py-2 text-left hover:bg-matsu-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-matsu"
                            >
                              <PlotSummary plot={plot} />
                            </button>
                          ) : (
                            <div className="px-3 py-2">
                              <PlotSummary plot={plot} />
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </CemeteryMapPanel>
  );
}
