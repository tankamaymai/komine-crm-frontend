import type { CemeteryFrameStatus, CemeteryMapShapeKind } from './types';

/**
 * 地図の色。紙の地図と同じ見え方にするため、暗い画面でも変えない
 * （画面のトークンは暗い画面で明るさが反転するので使わない）。
 */
export const MAP_COLORS = {
  paper: '#f5f3ef',
  area: '#f1e9d8',
  areaLine: '#d8cbb1',
  number: '#1a1a1a',
  sectionName: '#2d5a3d',
  landmark: '#5c4a33',
  halo: '#ffffff',
  selected: '#264348',
  /** 案内するお墓の印。区画の色分けに使っていない赤 */
  mark: '#b3261e',
  /** 印刷する紙で、案内するお墓を塗る色。上に番号が読める薄さ */
  markFill: '#f3b8b1',
} as const;

/** 描く順。[塗り, 縁] */
export const SHAPE_LOOK: ReadonlyArray<[CemeteryMapShapeKind, string, string | null]> = [
  ['forest', '#b4c9a0', '#9db488'],
  ['ground', '#e6edda', '#b9c6a4'],
  ['lawn', '#d9e6c8', null],
  ['path', '#f4eee1', '#d3c7b0'],
  ['parking', '#e9e6e0', '#bdb5a6'],
  ['road', '#ffffff', '#c3b8a3'],
  ['slope', '#a9c193', '#8fa97a'],
  ['water', '#bfd8e6', '#8fb2c6'],
  ['building', '#d2c2ad', '#8b7355'],
];

export const STATUS_LABELS: Record<CemeteryFrameStatus, string> = {
  contracted: '契約中',
  reserved: '予約',
  vacant: '空き',
  partial: '一部空き',
  unsellable: '売却不可',
  unlinked: '台帳と未照合',
};

export const STATUS_ORDER = Object.keys(STATUS_LABELS) as CemeteryFrameStatus[];

export type StatusMark = 'circle' | 'cross';

/** 色だけに頼らないよう、模様・記号・縁の線も変える */
export const STATUS_LOOK: Record<
  CemeteryFrameStatus,
  { fill: string; line: string; pattern?: 'stripe' | 'half'; mark?: StatusMark; dashed?: boolean }
> = {
  contracted: { fill: '#dcc8a6', line: '#8b7355' },
  reserved: { fill: '#f3d9a0', line: '#8a5f14', pattern: 'stripe' },
  vacant: { fill: '#8fc7a3', line: '#2d5a3d', mark: 'circle' },
  partial: { fill: '#8fc7a3', line: '#2d5a3d', pattern: 'half' },
  unsellable: { fill: '#cfcdc9', line: '#6b6b6b', mark: 'cross' },
  unlinked: { fill: '#fffdf8', line: '#8b7355', dashed: true },
};

/** 状態を読めない時の、色を付けない枠 */
export const PLAIN_LOOK = { fill: '#fffdf8', line: '#8b7355' } as const;
