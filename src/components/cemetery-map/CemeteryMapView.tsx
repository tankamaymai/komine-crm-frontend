'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Map as MapIcon, MapPinOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useCemeteryMap } from '@/hooks/useCemeteryMap';
import { useCemeteryMapEdit } from '@/hooks/useCemeteryMapEdit';
import { useGraveLocation } from '@/hooks/useGraveLocation';
import { canPrintGuide } from '@/lib/cemetery-map/naming';
import { CemeteryFramePanel } from './CemeteryFramePanel';
import { CemeteryLocationPanel } from './CemeteryLocationPanel';
import { CemeteryMapCanvas } from './CemeteryMapCanvas';
import { CemeteryMapEditPanel } from './CemeteryMapEditPanel';
import { CemeteryMapLegend } from './CemeteryMapLegend';
import { CemeteryMapSearch } from './CemeteryMapSearch';
import { GraveGuideDialog } from './GraveGuideDialog';

/** 地図で見ているもの。枠を押したか、お墓を探して選んだかのどちらか一つ */
type Focus =
  | { kind: 'frame'; frameId: string }
  | {
      kind: 'grave';
      contractPlotId: string;
      /** 選ぶたびに増える。同じお墓を選び直した時も地図を動かすため */
      turn: number;
    };

/** 見ているものを住所に残す。台帳から「戻る」で同じ場所を開くため */
function rememberFocus(focus: Focus | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete('frame');
  url.searchParams.delete('locate');
  if (focus?.kind === 'frame') url.searchParams.set('frame', focus.frameId);
  if (focus?.kind === 'grave') url.searchParams.set('locate', focus.contractPlotId);
  window.history.replaceState(window.history.state, '', url);
}

interface CemeteryMapViewProps {
  initialFrameId: string | null;
  /** 場所を見せる契約の番号。枠の指定より優先する */
  initialLocateId: string | null;
  /** 増えたら契約の状態を読み直す */
  refreshKey: number;
  canRegister: boolean;
  /** 登録したばかりで、これから地図の場所を決める区画 */
  placePlotId?: string | null;
  onPlaceStarted?: () => void;
  onShowSections: () => void;
}

export function CemeteryMapView({
  initialFrameId,
  initialLocateId,
  refreshKey,
  canRegister,
  placePlotId = null,
  onPlaceStarted,
  onShowSections,
}: CemeteryMapViewProps) {
  const { map, isLoading, error, statuses, statusError, reload, refreshMap, refreshStatuses } =
    useCemeteryMap();
  const [focus, setFocus] = useState<Focus | null>(() => {
    if (initialLocateId) return { kind: 'grave', contractPlotId: initialLocateId, turn: 0 };
    return initialFrameId ? { kind: 'frame', frameId: initialFrameId } : null;
  });
  const graveId = focus?.kind === 'grave' ? focus.contractPlotId : null;
  /** 紙の見本を開くか。requested は枠の欄から頼まれた時で、確かめることが残っていれば開かない */
  const [guide, setGuide] = useState<'closed' | 'requested' | 'open'>('closed');

  const show = useCallback((next: Focus | null) => {
    setFocus(next);
    setGuide('closed');
    rememberFocus(next);
  }, []);
  const editor = useCemeteryMapEdit({
    map,
    refreshKey,
    refreshMap,
    onFinished: ([frameId]) => {
      // 探したお墓から始めた時は、その案内に戻る
      if (graveId === null) show(frameId ? { kind: 'frame', frameId } : null);
    },
  });
  const { edit, version, close: closeEdit, startById } = editor;
  const { location, hasFailed, retry } = useGraveLocation(graveId, version);

  /** 見るものを変えたら、直している途中でもやめる */
  const change = useCallback(
    (next: Focus | null) => {
      closeEdit();
      show(next);
    },
    [closeEdit, show]
  );
  const selectFrame = (frameId: string | null) => {
    if (edit?.kind === 'place') editor.pickFrame(frameId);
    // 枠を足す・分ける間に別の枠を押しても、途中の形を失わない
    else if (edit?.kind !== 'add' && edit?.kind !== 'split') change(frameId ? { kind: 'frame', frameId } : null);
  };
  const turn = useRef(0);
  const locate = (contractPlotId: string) => {
    turn.current += 1;
    change({ kind: 'grave', contractPlotId, turn: turn.current });
  };
  const printFromFrame = (contractPlotId: string) => {
    locate(contractPlotId);
    setGuide('requested');
  };

  const lastRefreshKey = useRef(refreshKey);
  useEffect(() => {
    if (lastRefreshKey.current === refreshKey) return;
    lastRefreshKey.current = refreshKey;
    void refreshStatuses();
  }, [refreshKey, refreshStatuses]);

  const isReady = map !== null;
  const startedPlotId = useRef<string | null>(null);
  useEffect(() => {
    if (!isReady || startedPlotId.current === placePlotId) return;
    startedPlotId.current = placePlotId;
    if (!placePlotId) return;
    onPlaceStarted?.();
    show(null);
    void startById(placePlotId);
  }, [isReady, onPlaceStarted, placePlotId, show, startById]);

  if (isLoading) {
    return <p className="p-6 text-sm text-hai">地図を読み込み中…</p>;
  }
  if (error) {
    return (
      <EmptyState
        className="m-3 md:m-6"
        icon={<MapIcon className="h-6 w-6" />}
        title={error}
        description="通信の状態を確かめてから、もう一度お試しください。"
        action={<Button onClick={() => void reload()}>もう一度</Button>}
      />
    );
  }
  if (!map) {
    return (
      <EmptyState
        className="m-3 md:m-6"
        icon={<MapIcon className="h-6 w-6" />}
        title="地図のデータがまだ入っていません"
        description="今までの集計や区画図は「区画別」で見られます。"
        action={<Button onClick={onShowSections}>区画別を見る</Button>}
      />
    );
  }

  const focusedId = focus?.kind === 'frame' ? focus.frameId : null;
  const frameId = edit?.kind === 'place' ? edit.frameId : edit ? null : focusedId;
  const selectedId = frameId && map.frames.some((frame) => frame.id === frameId) ? frameId : null;
  const mark =
    focus?.kind === 'grave' && location && edit?.kind !== 'add'
      ? {
          key: `${focus.contractPlotId}:${focus.turn}`,
          frameIds: location.frameIds,
          sectionKey: location.sectionKey,
        }
      : null;

  const showsGuide =
    !edit &&
    location !== null &&
    canPrintGuide(location) &&
    (guide === 'open' || (guide === 'requested' && !location.burialDue));

  return (
    <section aria-label="霊園地図" className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2 border-b border-gin bg-white px-3 py-2 md:flex-row md:items-center md:gap-4 md:px-4">
        <CemeteryMapSearch onPick={locate} />
        {statusError ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-beni">
            <p>{statusError}</p>
            <Button size="sm" variant="outline" onClick={() => void refreshStatuses()}>
              もう一度
            </Button>
          </div>
        ) : (
          <CemeteryMapLegend />
        )}
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 md:ml-auto"
          aria-pressed={edit?.kind === 'list'}
          onClick={() => {
            show(null);
            if (edit?.kind === 'list') closeEdit();
            else editor.openList();
          }}
        >
          <MapPinOff className="mr-1 h-4 w-4" aria-hidden="true" />
          場所が未登録の区画
        </Button>
      </div>
      <div className="flex min-h-[360px] flex-1 flex-col md:flex-row">
        <div className="min-h-0 min-w-0 flex-1">
          <CemeteryMapCanvas
            map={map}
            statuses={statuses}
            selectedId={selectedId}
            mark={mark}
            candidateIds={editor.candidateIds}
            drafts={editor.drafts}
            onDraftMove={edit?.kind === 'add' ? editor.moveDraft : undefined}
            focusOn={editor.spot}
            onSelect={selectFrame}
          />
        </div>
        <CemeteryMapEditPanel editor={editor} frames={map.frames} canRegister={canRegister} />
        {!edit && selectedId && (
          <CemeteryFramePanel
            frameId={selectedId}
            status={statuses?.[selectedId] ?? null}
            refreshKey={version}
            canRegister={canRegister}
            onPrint={printFromFrame}
            onMove={(plot) => editor.startFromFrame(plot, selectedId)}
            saver={editor.saver}
            onSplit={editor.startSplit}
            onReread={editor.reread}
            onClose={() => change(null)}
          />
        )}
        {!edit && graveId && (
          <CemeteryLocationPanel
            location={location}
            hasFailed={hasFailed}
            onRetry={retry}
            onPrint={() => setGuide('open')}
            onPlace={
              canRegister && location ? () => void startById(location.physicalPlotId) : null
            }
            onClose={() => change(null)}
          />
        )}
      </div>
      {showsGuide && (
        <GraveGuideDialog map={map} location={location} onClose={() => setGuide('closed')} />
      )}
    </section>
  );
}
