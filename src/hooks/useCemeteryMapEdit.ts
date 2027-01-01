import { useCallback, useMemo, useRef, useState } from 'react';
import { getUnplacedPlots } from '@/lib/api/cemetery-map';
import {
  placingFromFrame,
  placingFromList,
  type CemeteryMapEdit,
  type PlacingPlot,
} from '@/lib/cemetery-map/edit';
import { besideQuad, moveQuad, overlaps } from '@/lib/cemetery-map/geometry';
import { plotNumberOf } from '@/lib/cemetery-map/naming';
import { longerSide, splitParts, suggestSplit, type SplitDraft } from '@/lib/cemetery-map/split';
import type {
  CemeteryFrameDetail,
  CemeteryFramePlot,
  CemeteryMap,
  MapPoint,
  UnplacedPlot,
} from '@/lib/cemetery-map/types';
import { showWarning } from '@/lib/toast';
import { useCemeteryMapSave } from './useCemeteryMapSave';

interface CemeteryMapEditOptions {
  map: CemeteryMap | null;
  /** 契約の状態が変わるたびに増える */
  refreshKey: number;
  refreshMap: () => Promise<void>;
  /** 直し終えた枠。一覧から始めた時は、一覧に戻るので呼ばない */
  onFinished: (frameIds: string[]) => void;
}

/** 地図を直す流れ（一覧 → 場所を決める → 枠を足す、枠を分ける）と、その間に地図へ重ねる物 */
export function useCemeteryMapEdit({
  map,
  refreshKey,
  refreshMap,
  onFinished,
}: CemeteryMapEditOptions) {
  const [edit, setEdit] = useState<CemeteryMapEdit | null>(null);
  const [editCount, setEditCount] = useState(0);
  const [spot, setSpot] = useState<{ key: string; points: MapPoint[] } | null>(null);
  const spotCount = useRef(0);

  const reread = useCallback(() => {
    setEditCount((n) => n + 1);
    void refreshMap();
  }, [refreshMap]);

  const saver = useCemeteryMapSave((frameIds) => {
    reread();
    if (edit && 'isFromList' in edit && edit.isFromList) {
      setEdit({ kind: 'list' });
    } else {
      setEdit(null);
      onFinished(frameIds);
    }
  });
  const { clearError } = saver;

  /** 別の区画を読んでいる途中で先に進んだ時、遅れて届いた方で上書きしない */
  const latestStart = useRef(0);
  const change = useCallback(
    (next: CemeteryMapEdit | null) => {
      latestStart.current += 1;
      clearError();
      setEdit(next);
    },
    [clearError]
  );

  const cornersOf = useCallback(
    (frameIds: string[]): MapPoint[] =>
      map?.frames.filter((frame) => frameIds.includes(frame.id)).flatMap((f) => f.corners) ?? [],
    [map]
  );
  const moveTo = useCallback((points: MapPoint[]) => {
    if (points.length === 0) return;
    spotCount.current += 1;
    setSpot({ key: String(spotCount.current), points });
  }, []);

  const startPlacing = useCallback(
    (plot: PlacingPlot, isFromList: boolean) => {
      change({ kind: 'place', plot, frameId: plot.currentFrameId, isFromList });
      const near = plot.currentFrameId ? [plot.currentFrameId] : plot.candidateIds;
      const section = map?.base.sections.find((item) => item.key === plot.sectionKey);
      moveTo(near.length > 0 ? cornersOf(near) : (section?.outline.flat() ?? []));
    },
    [change, cornersOf, map, moveTo]
  );

  /** 区画の番号だけが分かっている時に、一覧から探して始める */
  const startById = useCallback(
    async (physicalPlotId: string) => {
      latestStart.current += 1;
      const turn = latestStart.current;
      const response = await getUnplacedPlots().catch(() => null);
      if (turn !== latestStart.current) return;
      if (!response?.success) {
        showWarning('区画の内容を読み込めませんでした。もう一度お試しください');
        return;
      }
      const group = response.data.groups.find((item) =>
        item.plots.some((plot) => plot.physicalPlotId === physicalPlotId)
      );
      const plot = group?.plots.find((item) => item.physicalPlotId === physicalPlotId);
      if (group && plot) {
        startPlacing(placingFromList(plot, group.sectionKey), false);
      } else {
        showWarning('この区画の場所は、もう地図にあります');
        setEditCount((n) => n + 1);
      }
    },
    [startPlacing]
  );

  const pickFrame = (frameId: string | null) => {
    if (edit?.kind === 'place') change({ ...edit, frameId });
  };

  const startAdding = (beside: CemeteryFrameDetail, keepOthers: boolean) => {
    if (edit?.kind !== 'place') return;
    const from = cornersOf([beside.id]);
    if (from.length !== 4) return;
    const corners = besideQuad(from, map?.frames.map((frame) => frame.corners));
    change({
      kind: 'add',
      plot: edit.plot,
      besideId: beside.id,
      frame: {
        sectionKey: edit.plot.sectionKey ?? beside.sectionKey,
        label: plotNumberOf(edit.plot),
        corners,
      },
      keepOthers,
      isFromList: edit.isFromList,
    });
    moveTo([...from, ...corners]);
  };

  const startSplit = (detail: CemeteryFrameDetail) => {
    const corners = cornersOf([detail.id]);
    if (corners.length !== 4) return;
    change({
      kind: 'split',
      frameId: detail.id,
      draft: { axis: longerSide(corners), ...suggestSplit(detail, 2) },
    });
    moveTo(corners);
  };

  const moveDraft = (dx: number, dy: number) =>
    setEdit((current) =>
      current?.kind === 'add'
        ? {
            ...current,
            frame: { ...current.frame, corners: moveQuad(current.frame.corners, dx, dy) },
          }
        : current
    );

  /** 一つ前へ戻る */
  const back = () => {
    if (edit?.kind === 'add') {
      const { plot, besideId, isFromList } = edit;
      change({ kind: 'place', plot, frameId: besideId, isFromList });
    } else {
      change(edit?.kind === 'place' && edit.isFromList ? { kind: 'list' } : null);
    }
  };

  /** 足そうとしている枠と重なっている、今ある枠 */
  const overlapped = useMemo(
    () =>
      edit?.kind === 'add'
        ? (map?.frames.filter((frame) => overlaps(edit.frame.corners, frame.corners)) ?? [])
        : [],
    [edit, map]
  );
  const splitCorners = useMemo(
    () => (edit?.kind === 'split' ? cornersOf([edit.frameId]) : []),
    [cornersOf, edit]
  );
  const drafts = useMemo(() => {
    if (edit?.kind === 'add') {
      return [{ key: 'new', corners: edit.frame.corners, label: edit.frame.label.trim() }];
    }
    if (edit?.kind === 'split' && splitCorners.length === 4) {
      return splitParts(splitCorners, edit.draft).map((part, i) => ({ key: String(i), ...part }));
    }
    return undefined;
  }, [edit, splitCorners]);

  return {
    edit,
    /** 枠・案内・一覧を読み直す合図 */
    version: refreshKey + editCount,
    saver,
    spot,
    drafts,
    candidateIds: edit?.kind === 'place' ? edit.plot.candidateIds : undefined,
    openList: () => change({ kind: 'list' }),
    startFromList: (plot: UnplacedPlot, sectionKey: string | null) =>
      startPlacing(placingFromList(plot, sectionKey), true),
    startFromFrame: (plot: CemeteryFramePlot, frameId: string) =>
      startPlacing(placingFromFrame(plot, frameId), false),
    startById,
    pickFrame,
    /** 候補を押した時。地図もその枠へ動かす */
    showFrame: (frameId: string) => {
      pickFrame(frameId);
      moveTo(cornersOf([frameId]));
    },
    startAdding,
    overlapped,
    changeDraft: (frame: Extract<CemeteryMapEdit, { kind: 'add' }>['frame']) =>
      setEdit((current) => (current?.kind === 'add' ? { ...current, frame } : current)),
    moveDraft,
    startSplit,
    /** 分ける前の枠の形 */
    splitCorners,
    changeSplit: (draft: SplitDraft) =>
      setEdit((current) => (current?.kind === 'split' ? { ...current, draft } : current)),
    back,
    close: useCallback(() => change(null), [change]),
    reread: () => {
      clearError();
      reread();
    },
  };
}

export type CemeteryMapEditor = ReturnType<typeof useCemeteryMapEdit>;
