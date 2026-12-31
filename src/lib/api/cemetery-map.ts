import { apiGet, shouldUseMockData } from './client';
import type { ApiResponse } from './types';
import {
  SAMPLE_CEMETERY_MAP,
  SAMPLE_CEMETERY_STATUSES,
  sampleFrameDetail,
  sampleLocation,
  sampleSearch,
} from '@/lib/cemetery-map/sample';
import type {
  CemeteryFrameDetail,
  CemeteryFrameStatuses,
  CemeteryMap,
  CemeteryMapLocation,
  CemeterySearchResult,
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
