/**
 * 台紙や封筒の絵を刷らずに、文字だけを印刷できる書類かどうか。
 * できる書類はボタンの名前を、できない書類は null を返す。
 */
export function textOnlyPrintLabel(doc: {
  templateType?: string | null;
  type?: string;
}): '台紙に文字だけ印刷' | '封筒に文字だけ印刷' | null {
  const is = (templateType: string, type: string) =>
    doc.templateType === templateType || doc.type === type;
  if (is('envelope-letter', 'envelope_letter') || is('envelope-base', 'envelope_base')) {
    return '封筒に文字だけ印刷';
  }
  return is('permit', 'permit') ? '台紙に文字だけ印刷' : null;
}
