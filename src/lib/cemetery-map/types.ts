/** 霊園の地図の座標。横幅・高さは CemeteryMap の width / height */
export type MapPoint = [number, number];

export type CemeteryMapShapeKind =
  | 'forest'
  | 'ground'
  | 'lawn'
  | 'path'
  | 'parking'
  | 'road'
  | 'slope'
  | 'water'
  | 'building';

export interface CemeteryMapShape {
  kind: CemeteryMapShapeKind;
  points: MapPoint[];
  /** ある時は、この太さの線（道）として描く */
  width?: number;
  /** 区の地色より上に描く */
  over?: boolean;
  cap?: 'butt' | 'round';
}

export interface CemeteryMapLandmark {
  label: string;
  at: MapPoint;
  size?: number;
  angle?: number;
}

export interface CemeteryMapSection {
  key: string;
  period: string;
  title: string;
  labelAt: MapPoint | null;
  outline: MapPoint[][];
  size?: number;
  angle?: number;
}

export interface CemeteryMapFrame {
  id: string;
  kind: 'grave' | 'facility';
  sectionKey: string;
  label: string | null;
  corners: MapPoint[];
}

export interface CemeteryMap {
  id: string;
  name: string;
  width: number;
  height: number;
  base: {
    shapes: CemeteryMapShape[];
    landmarks: CemeteryMapLandmark[];
    sections: CemeteryMapSection[];
  };
  updatedAt: string;
  frames: CemeteryMapFrame[];
}

export type CemeteryFrameStatus =
  | 'contracted'
  | 'reserved'
  | 'vacant'
  | 'partial'
  | 'unsellable'
  | 'unlinked';

export type CemeteryFrameStatuses = Record<string, CemeteryFrameStatus>;

export interface CemeteryFramePlot {
  id: string;
  plotNumber: string;
  displayNumber: string | null;
  areaName: string;
  areaSqm: number;
  overlayStatus: 'vacant' | 'reserved' | 'contracted';
  contractorName: string | null;
  reservationDate: string | null;
  contractPlotId: string | null;
  /** auto = 番号が合うので自動で、staff = 職員が決めて結んだ */
  linkSource: 'auto' | 'staff';
  /** 場所を決めた後に、台帳の番号か区が変わった */
  needsCheck: boolean;
}

export interface CemeteryFrameDetail {
  id: string;
  kind: 'grave' | 'facility';
  sectionKey: string;
  sectionTitle: string;
  period: string;
  label: string | null;
  status: CemeteryFrameStatus;
  /** 直す時に添える。ほかの人が先に直していないかを裏側が確かめる */
  updatedAt: string;
  /** 元に戻せる時、何を戻すか */
  undo: 'added' | 'split' | null;
  plots: CemeteryFramePlot[];
}

/** 地図に場所が無いか、場所を確かめ直したい区画 */
export interface UnplacedPlot {
  physicalPlotId: string;
  plotNumber: string;
  displayNumber: string | null;
  areaName: string;
  status: CemeteryFramePlot['overlayStatus'];
  contractPlotId: string | null;
  contractorName: string | null;
  reason: 'unplaced' | 'check';
  /** unplaced では番号の近い候補の枠、check では今つながっている枠 */
  frameIds: string[];
}

export interface UnplacedGroup {
  key: string;
  /** 地図の区が一つに決まらない時は null */
  sectionKey: string | null;
  title: string;
  period: string;
  plots: UnplacedPlot[];
}

export interface FramePlotsInput {
  updatedAt: string;
  /** この枠につなぐ区画の全部 */
  physicalPlotIds: string[];
  keepOthers?: boolean;
}

export interface NewFrameInput {
  sectionKey: string;
  label: string | null;
  corners: MapPoint[];
  physicalPlotIds: string[];
  keepOthers?: boolean;
}

export interface SplitFrameInput {
  updatedAt: string;
  parts: Array<{ label: string | null; corners: MapPoint[]; physicalPlotIds: string[] }>;
}

/** 直した後に選んで見せる枠 */
export interface CemeteryMapEditResult {
  frameIds: string[];
}

/** 案内するお墓の候補 */
export interface CemeteryMapCandidate {
  contractPlotId: string;
  contractorName: string | null;
  buriedNames: string[];
  period: string;
  areaName: string;
  plotNumber: string;
  displayNumber: string | null;
  status: 'contracted' | 'reserved';
}

export interface CemeterySearchResult {
  items: CemeteryMapCandidate[];
  total: number;
  page: number;
  pageSize: number;
}

/** 1つの契約のお墓が、地図のどこにあるか */
export interface CemeteryMapLocation {
  contractPlotId: string;
  physicalPlotId: string;
  state: 'placed' | 'unplaced' | 'terminated';
  status: CemeteryFramePlot['overlayStatus'];
  contractorName: string | null;
  period: string;
  sectionTitle: string;
  plotNumber: string;
  displayNumber: string | null;
  /** 印を付ける枠。placed の時だけ入る */
  frameIds: string[];
  /** 区の範囲。unplaced では、一つに決まる時だけ入る */
  sectionKey: string | null;
  facility: boolean;
  /** 施設の中の並びを示す区画図 */
  plotMapId: string | null;
  /** 合祀の予定日を過ぎている */
  burialDue: boolean;
}
