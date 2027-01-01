import type { SplitDraft } from './split';
import type { CemeteryFramePlot, MapPoint, UnplacedPlot } from './types';

/** これから地図の場所を決める区画 */
export interface PlacingPlot {
  physicalPlotId: string;
  plotNumber: string;
  displayNumber: string | null;
  areaName: string;
  contractorName: string | null;
  /** 台帳の区にあたる地図の区。分からない時は null */
  sectionKey: string | null;
  /** もう地図のどこかにある */
  isPlaced: boolean;
  /** 番号の近い枠 */
  candidateIds: string[];
  /** 今つながっている枠 */
  currentFrameId: string | null;
}

export const placingFromList = (plot: UnplacedPlot, sectionKey: string | null): PlacingPlot => {
  const isPlaced = plot.reason === 'check';
  return {
    physicalPlotId: plot.physicalPlotId,
    plotNumber: plot.plotNumber,
    displayNumber: plot.displayNumber,
    areaName: plot.areaName,
    contractorName: plot.contractorName,
    sectionKey,
    isPlaced,
    candidateIds: isPlaced ? [] : plot.frameIds,
    currentFrameId: isPlaced ? (plot.frameIds[0] ?? null) : null,
  };
};

export const placingFromFrame = (plot: CemeteryFramePlot, frameId: string): PlacingPlot => ({
  physicalPlotId: plot.id,
  plotNumber: plot.plotNumber,
  displayNumber: plot.displayNumber,
  areaName: plot.areaName,
  contractorName: plot.contractorName,
  sectionKey: null,
  isPlaced: true,
  candidateIds: [],
  currentFrameId: frameId,
});

/** 足している途中の枠 */
export interface NewFrameDraft {
  sectionKey: string;
  label: string;
  corners: MapPoint[];
}

/** 地図で直していること */
export type CemeteryMapEdit =
  | { kind: 'list' }
  | { kind: 'place'; plot: PlacingPlot; frameId: string | null; isFromList: boolean }
  | {
      kind: 'add';
      plot: PlacingPlot;
      /** 写した元の枠。やめた時はここへ戻る */
      besideId: string;
      frame: NewFrameDraft;
      keepOthers: boolean;
      isFromList: boolean;
    }
  | { kind: 'split'; frameId: string; draft: SplitDraft };
