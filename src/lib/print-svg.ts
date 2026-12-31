const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`).replace(/&#38;/g, '&amp;');

/** A4縦の1枚として印刷する。印刷用の窓を開けなければ false */
export function printSvg(svg: SVGSVGElement, title: string): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  win.document.write(`<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    body > svg { display: block; width: 210mm; height: 296.5mm; }
  </style></head><body>${new XMLSerializer().serializeToString(svg)}</body></html>`);
  win.document.close();
  win.focus();
  window.setTimeout(() => win.print(), 200);
  return true;
}
