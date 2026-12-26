/**
 * 区画の詳細を2分間覚えておき、画面を行き来するたびに取り直さないようにする。
 *
 * 何かを保存したら、必ずすべて忘れる（client.ts の書き込み処理から呼ぶ）。
 * 忘れないと、保存したのに詳細画面に古い内容が出て、保存されていないように見える。
 * 契約者は複数の区画で共有していることがあるので、直した区画だけでなく全部を忘れる。
 */

import type { PlotDetailResponse } from '@komine/types';

const DETAIL_CACHE_TTL = 2 * 60 * 1000; // 2分
const detailCache = new Map<string, { data: PlotDetailResponse; timestamp: number }>();
let generation = 0;

export function getCachedPlotDetail(id: string): PlotDetailResponse | null {
  const cached = detailCache.get(id);
  if (!cached) return null;
  if (Date.now() - cached.timestamp > DETAIL_CACHE_TTL) {
    detailCache.delete(id);
    return null;
  }
  return cached.data;
}

/**
 * 取得を始める前に呼び、届いた内容を、返ってきた関数に渡して覚えさせる。
 * 取得の途中で保存があったら、届いた内容は古いかもしれないので覚えない。
 */
export function startCachingPlotDetail(id: string): (data: PlotDetailResponse) => void {
  const startedAt = generation;
  return (data) => {
    if (startedAt === generation) detailCache.set(id, { data, timestamp: Date.now() });
  };
}

export function clearPlotDetailCache(): void {
  generation += 1;
  detailCache.clear();
}
