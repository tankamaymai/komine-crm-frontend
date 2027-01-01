import type {
  CemeteryFrameDetail,
  CemeteryFrameStatus,
  CemeteryFrameStatuses,
  CemeteryMap,
  CemeteryMapLocation,
  CemeterySearchResult,
  MapPoint,
  UnplacedGroup,
} from './types';

/** 見本用の架空の霊園。実在の場所・番号とは関係がない */
const STATUS_BY_LABEL: Record<string, CemeteryFrameStatus> = {
  '1': 'contracted',
  '2': 'reserved',
  '3': 'vacant',
  '4・5': 'partial',
  '6': 'unsellable',
};

const box = (x: number, y: number, w: number, h: number): MapPoint[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

const graves = ['1', '2', '3', '4・5', '6', null].map((label, i) => ({
  id: `sample-${i + 1}`,
  kind: 'grave' as const,
  sectionKey: '見本',
  label,
  corners: box(100 + i * 24, 100, 20, 14),
}));

export const SAMPLE_CEMETERY_MAP: CemeteryMap = {
  id: 'sample-map',
  name: '見本の霊園',
  width: 400,
  height: 300,
  base: {
    shapes: [
      { kind: 'ground', points: box(20, 20, 360, 260) },
      { kind: 'road', points: [[20, 150], [380, 150]], width: 12 },
      { kind: 'building', points: box(290, 190, 50, 40), over: true },
    ],
    landmarks: [{ label: '見本の池', at: [80, 230] }],
    sections: [
      {
        key: '見本',
        period: '第1期',
        title: '見本区',
        labelAt: [170, 80],
        outline: [box(90, 90, 160, 34)],
      },
      { key: '見本堂', period: '第2期', title: '見本堂', labelAt: [315, 180], outline: [] },
    ],
  },
  updatedAt: '2026-01-01T00:00:00.000Z',
  frames: [
    ...graves,
    {
      id: 'sample-hall',
      kind: 'facility',
      sectionKey: '見本堂',
      label: null,
      corners: box(290, 190, 50, 40),
    },
  ],
};

export const SAMPLE_CEMETERY_STATUSES: CemeteryFrameStatuses = Object.fromEntries(
  SAMPLE_CEMETERY_MAP.frames.map((frame) => [
    frame.id,
    (frame.label && STATUS_BY_LABEL[frame.label]) || 'unlinked',
  ])
);

export function sampleFrameDetail(frameId: string): CemeteryFrameDetail | null {
  const frame = SAMPLE_CEMETERY_MAP.frames.find((item) => item.id === frameId);
  if (!frame) return null;
  const section = SAMPLE_CEMETERY_MAP.base.sections.find((item) => item.key === frame.sectionKey);
  const status = SAMPLE_CEMETERY_STATUSES[frame.id] ?? 'unlinked';
  const plot = (number: string, overlayStatus: 'vacant' | 'reserved' | 'contracted') => ({
    id: `sample-plot-${number}`,
    plotNumber: number,
    displayNumber: number,
    areaName: frame.sectionKey,
    areaSqm: 3.6,
    overlayStatus,
    contractorName: overlayStatus === 'vacant' ? null : '見本 花子',
    reservationDate: overlayStatus === 'reserved' ? '2026-01-15' : null,
    contractPlotId: overlayStatus === 'vacant' ? null : `sample-contract-${number}`,
    linkSource: 'auto' as const,
    needsCheck: false,
  });
  const plots =
    status === 'partial'
      ? [plot('4', 'contracted'), plot('5', 'vacant')]
      : status === 'contracted' || status === 'reserved' || status === 'vacant'
        ? [plot(frame.label ?? '', status)]
        : [];
  return {
    id: frame.id,
    kind: frame.kind,
    sectionKey: frame.sectionKey,
    sectionTitle: section?.title ?? frame.sectionKey,
    period: section?.period ?? '',
    label: frame.label,
    status,
    updatedAt: '2026-01-01T00:00:00.000Z',
    undo: null,
    plots,
  };
}

const location = (
  number: string,
  frameId: string | null,
  extra: Partial<CemeteryMapLocation> = {}
): CemeteryMapLocation => ({
  contractPlotId: `sample-contract-${number}`,
  physicalPlotId: `sample-plot-${number}`,
  state: frameId ? 'placed' : 'unplaced',
  status: 'contracted',
  contractorName: '見本 花子',
  period: '第1期',
  sectionTitle: '見本区',
  plotNumber: number,
  displayNumber: number,
  frameIds: frameId ? [frameId] : [],
  sectionKey: '見本',
  facility: false,
  plotMapId: null,
  burialDue: false,
  ...extra,
});

const SAMPLE_LOCATIONS: CemeteryMapLocation[] = [
  location('1', 'sample-1'),
  location('2', 'sample-2', { status: 'reserved' }),
  location('4', 'sample-4', { contractorName: '見本 一郎' }),
  location('7', null, { contractorName: '見本 二郎' }),
  location('8', 'sample-hall', {
    contractorName: '見本 三郎',
    period: '第2期',
    sectionTitle: '見本堂',
    sectionKey: '見本堂',
    facility: true,
  }),
];

export const sampleLocation = (contractPlotId: string): CemeteryMapLocation | null =>
  SAMPLE_LOCATIONS.find((item) => item.contractPlotId === contractPlotId) ?? null;

export function sampleSearch(query: string): CemeterySearchResult {
  const items = SAMPLE_LOCATIONS.filter(
    (item) => item.contractorName?.includes(query) || item.displayNumber?.includes(query)
  ).map((item) => ({
    contractPlotId: item.contractPlotId,
    contractorName: item.contractorName,
    buriedNames: [],
    period: item.period,
    areaName: item.sectionTitle,
    plotNumber: item.plotNumber,
    displayNumber: item.displayNumber,
    status: item.status === 'reserved' ? ('reserved' as const) : ('contracted' as const),
  }));
  return { items, total: items.length, page: 1, pageSize: 8 };
}

/** 地図に場所が無い、架空の区画 */
export const SAMPLE_UNPLACED: UnplacedGroup[] = [
  {
    key: '見本',
    sectionKey: '見本',
    title: '見本区',
    period: '第1期',
    plots: [
      {
        physicalPlotId: 'sample-plot-7',
        plotNumber: '7',
        displayNumber: '7',
        areaName: '見本',
        status: 'contracted',
        contractPlotId: 'sample-contract-7',
        contractorName: '見本 二郎',
        reason: 'unplaced',
        frameIds: ['sample-5', 'sample-6'],
      },
      {
        physicalPlotId: 'sample-plot-9',
        plotNumber: '9',
        displayNumber: '9',
        areaName: '見本',
        status: 'vacant',
        contractPlotId: null,
        contractorName: null,
        reason: 'unplaced',
        frameIds: [],
      },
    ],
  },
  {
    key: '見本の外',
    sectionKey: null,
    title: '見本の外',
    period: '',
    plots: [
      {
        physicalPlotId: 'sample-plot-10',
        plotNumber: '10',
        displayNumber: '10',
        areaName: '見本の外',
        status: 'reserved',
        contractPlotId: 'sample-contract-10',
        contractorName: '見本 四郎',
        reason: 'unplaced',
        frameIds: [],
      },
    ],
  },
];
