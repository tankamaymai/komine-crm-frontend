import { isLegacyPlotNumber } from '@/lib/legacy-plot-display';
import type { CemeteryMapLocation } from './types';

/** 「72番」。取り込み用の番号しか無い区画は「番号なし」 */
export function plotNumberText(plot: { displayNumber: string | null; plotNumber: string }): string {
  const number = plot.displayNumber || plot.plotNumber;
  return !number || isLegacyPlotNumber(number) ? '番号なし' : `${number}番`;
}

/** 台帳の区名「3」「A」を「3区」「A区」と読めるようにする */
export const areaText = (name: string): string =>
  /^[0-9A-Za-z０-９Ａ-Ｚ]{1,3}$/.test(name) ? `${name}区` : name;

/** 場所が一つに決まっていて、案内する相手がいる時だけ */
export const canPrintGuide = ({ state, status }: CemeteryMapLocation): boolean =>
  state === 'placed' && status !== 'vacant';
