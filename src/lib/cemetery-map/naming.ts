import { isLegacyPlotNumber } from '@/lib/legacy-plot-display';
import type { CemeteryMapLocation } from './types';

type Numbered = { displayNumber: string | null; plotNumber: string };

/** 人に見せる番号。取り込み用の番号しか無い区画は空 */
export function plotNumberOf(plot: Numbered): string {
  const number = plot.displayNumber || plot.plotNumber;
  return !number || isLegacyPlotNumber(number) ? '' : number;
}

const numberText = (number: string | null) => (number ? `${number}番` : '番号なし');

/** 「72番」か「番号なし」 */
export const plotNumberText = (plot: Numbered): string => numberText(plotNumberOf(plot));

/** 地図の枠の呼び方 */
export const frameText = (frame: { label: string | null }): string => numberText(frame.label);

/** 台帳の区名「3」「A」を「3区」「A区」と読めるようにする */
export const areaText = (name: string): string =>
  /^[0-9A-Za-z０-９Ａ-Ｚ]{1,3}$/.test(name) ? `${name}区` : name;

/** 場所が一つに決まっていて、案内する相手がいる時だけ */
export const canPrintGuide = ({ state, status }: CemeteryMapLocation): boolean =>
  state === 'placed' && status !== 'vacant';
