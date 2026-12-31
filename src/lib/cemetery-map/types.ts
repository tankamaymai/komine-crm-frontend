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
}

export interface CemeteryFrameDetail {
  id: string;
  kind: 'grave' | 'facility';
  sectionKey: string;
  sectionTitle: string;
  period: string;
  label: string | null;
  status: CemeteryFrameStatus;
  plots: CemeteryFramePlot[];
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
