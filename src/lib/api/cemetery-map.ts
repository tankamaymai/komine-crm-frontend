import { apiDelete, apiGet, apiPost, apiPut, shouldUseMockData } from './client';
import type { ApiResponse } from './types';
import {
  SAMPLE_CEMETERY_MAP,
  SAMPLE_CEMETERY_STATUSES,
  SAMPLE_UNPLACED,
  sampleFrameDetail,
  sampleLocation,
  sampleSearch,
} from '@/lib/cemetery-map/sample';
import type {
  CemeteryFrameDetail,
  CemeteryFrameStatuses,
  CemeteryMap,
  CemeteryMapEditResult,
  CemeteryMapLocation,
  CemeterySearchResult,
  FramePlotsInput,
  NewFrameInput,
  SplitFrameInput,
  UnplacedGroup,
} from '@/lib/cemetery-map/types';

const BASE = '/plots/inventory/cemetery-map';

/** 地図の形。まだ取り込んでいない時は map が null */
export async function getCemeteryMap(): Promise<ApiResponse<{ map: CemeteryMap | null }>> {
  if (shouldUseMockData()) return { success: true, data: { map: SAMPLE_CEMETERY_MAP } };
  return apiGet(BASE);
}

/** 枠ごとの状態。名前は含まれない */
export async function getCemeteryMapStatuses(): Promise<
  ApiResponse<{ statuses: CemeteryFrameStatuses }>
> {
  if (shouldUseMockData()) return { success: true, data: { statuses: SAMPLE_CEMETERY_STATUSES } };
  return apiGet(`${BASE}/status`);
}

/** 1つの枠につながる区画と契約者名 */
export async function getCemeteryMapFrame(
  frameId: string
): Promise<ApiResponse<CemeteryFrameDetail>> {
  if (shouldUseMockData()) {
    const data = sampleFrameDetail(frameId);
    return data
      ? { success: true, data }
      : { success: false, error: { code: 'NOT_FOUND', message: '指定された枠が見つかりません' } };
  }
  return apiGet(`${BASE}/frames/${encodeURIComponent(frameId)}`);
}

/** 案内するお墓を探す（契約中と予約） */
export async function searchCemeteryMap(
  query: string,
  page: number
): Promise<ApiResponse<CemeterySearchResult>> {
  if (shouldUseMockData()) return { success: true, data: sampleSearch(query) };
  return apiGet(`${BASE}/search`, { q: query, page });
}

/** 契約のお墓の場所。決まっていない時はその理由 */
export async function locateContractPlot(
  contractPlotId: string
): Promise<ApiResponse<CemeteryMapLocation>> {
  if (shouldUseMockData()) {
    const data = sampleLocation(contractPlotId);
    return data
      ? { success: true, data }
      : { success: false, error: { code: 'NOT_FOUND', message: '指定された契約が見つかりません' } };
  }
  return apiGet(`${BASE}/locate`, { contractPlotId });
}

/** 地図に場所が無い区画と、場所を確かめ直したい区画 */
export async function getUnplacedPlots(): Promise<ApiResponse<{ groups: UnplacedGroup[] }>> {
  if (shouldUseMockData()) return { success: true, data: { groups: SAMPLE_UNPLACED } };
  return apiGet(`${BASE}/unplaced`);
}

type EditResponse = Promise<ApiResponse<CemeteryMapEditResult>>;

const framePath = (frameId: string) => `${BASE}/frames/${encodeURIComponent(frameId)}`;

/** 見本のデータは保存先が無い。直せたように見せない */
const notEditable = async (): EditResponse => ({
  success: false,
  error: { code: 'MOCK_DATA', message: '見本のデータでは地図を直せません' },
});

/** 枠につなぐ区画を決める */
export function setFramePlots(frameId: string, input: FramePlotsInput): EditResponse {
  return shouldUseMockData() ? notEditable() : apiPut(`${framePath(frameId)}/plots`, input);
}

/** 地図に無い枠を足す */
export function addFrame(input: NewFrameInput): EditResponse {
  return shouldUseMockData() ? notEditable() : apiPost(`${BASE}/frames`, input);
}

/** 1つの枠を2〜4つに分ける */
export function splitFrame(frameId: string, input: SplitFrameInput): EditResponse {
  return shouldUseMockData() ? notEditable() : apiPost(`${framePath(frameId)}/split`, input);
}

/** 足した枠・分けた枠を、する前に戻す */
export function undoFrame(frameId: string, updatedAt: string): EditResponse {
  return shouldUseMockData()
    ? notEditable()
    : apiDelete(`${framePath(frameId)}?updatedAt=${encodeURIComponent(updatedAt)}`);
}
