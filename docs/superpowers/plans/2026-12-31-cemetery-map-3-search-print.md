# 霊園の地図 ③ 探す・印刷 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 名前や番号でお墓を探して地図に印を付け、A4縦1枚の「お墓のご案内」を印刷できるようにする。

**Architecture:** 裏側に「地図用の検索」と「契約の場所を答える」窓口を足す。画面は URL の `?locate=<契約の番号>` を印の元にし、紙は1枚の SVG（210×297）として描いて、見本と印刷で同じものを使う。

**Tech Stack:** 裏側 Express 5 / Prisma 7 / zod 4 / jest。画面 Next.js 16 / React 19 / Tailwind 3 / jest + testing-library。

**Spec:** `docs/superpowers/specs/2026-12-30-cemetery-map-design.md`（「探す」「印刷する紙」）

## Global Constraints

- 見る・探す・印刷は全員（viewer を含む）。
- 違うお墓に印を付けない。一つに決められない時は印を出さず「場所が未登録です」。
- 候補が1件でも自動では決めず、職員が押して決める。
- 渡す紙に、ほかの家の名前・契約や空きの色分け・道順の線を載せない。
- 検索の返事に電話・住所を入れない。URL に名前を入れない。
- 最小の画面幅は 375px。色は和モダンのトークン、数字は `tabular-nums`、明朝は見出しだけ。
- テスト・見本は架空の霊園と架空の名前だけ。実際の座標・番号の一覧・件数を置き場に入れない。
- 印刷したことは書類の履歴に残さない。
- commit / push / PR はユーザーの依頼があるまで行わない（各 Task の Commit は省く）。

## Review Focus

1. 素早く2回探した・別のお墓を続けて選んだ → 後から選んだ方だけが出る（古い返事で上書きしない）。
2. 施設の中の区画図で位置が見つからない → 位置を示さず、建物のまわりの地図に切り替える。
3. とても長い名前・番号 → 紙からはみ出さず、縮んで1枚に収まる。
4. 解約済み・場所が未登録のお墓の URL を直接開いた → 印も印刷ボタンも出ない。
5. 地図の端のお墓 → 矢印が紙の地図の枠の外へ切れない。

## 決めたこと

- 台帳の `GET /plots?search=` は解約済みを含み、予約だけの契約を含まない。検索の条件だけを共有し、地図用の窓口を別に作る。
- 契約も予約もない区画の契約番号を開いた時は、印は出すが印刷はできない（案内する相手がいないため）。
- 施設は結びついた枠の `plot_map_id` で区画図を決める。紙では `plotLabel` だけを使い、名字の入る `displayLabel` は使わない。
- 場所が未登録の時の「区の範囲」は、`areas` に一致する区が1つだけの時に出す。

---

### Task 1: 検索の条件を共有し、地図用の検索を作る（裏側）

**Files:**
- Create: `src/plots/services/plotSearchCondition.ts`, `src/plots/services/cemeteryMapSearchService.ts`
- Modify: `src/plots/controllers/getPlots.ts`（`if (search)` の中）
- Test: `tests/plots/services/cemeteryMapSearchService.test.ts`

**Interfaces — Produces:**
- `plotSearchConditions(search: string): Prisma.ContractPlotWhereInput[]`
- `searchCemeteryMap(prisma, query: string, page: number): Promise<{ items: CemeteryMapCandidate[]; total: number; page: number; pageSize: number }>`（`pageSize` = 8）
- `CemeteryMapCandidate = { contractPlotId, contractorName: string | null, buriedNames: string[], period, areaName, plotNumber, displayNumber: string | null, status: 'contracted' | 'reserved' }`

- [ ] **Step 1:** 失敗するテスト: 条件が「削除されていない・解約でない・契約中か予約あり・物理区画が削除されていない」と検索条件の両方を持つ／台帳と同じ並び／9件目は2ページ目／返事のキーに電話・住所がない／前後の空白を除いて探す
- [ ] **Step 2:** `npx jest tests/plots/services/cemeteryMapSearchService.test.ts` → FAIL（モジュールなし）
- [ ] **Step 3:** 実装。並びは `compareLedgerOrder` と `loadSectionPeriodMap`
- [ ] **Step 4:** 同じコマンドと `npx jest tests/plots` → PASS

### Task 2: 契約の場所を答える（裏側）

**Files:**
- Create: `src/plots/services/cemeteryMapLocateService.ts`
- Test: `tests/plots/services/cemeteryMapLocateService.test.ts`

**Interfaces — Produces:** `locateContractPlot(prisma, contractPlotId, today?: Date): Promise<CemeteryMapLocation | null>`

```ts
interface CemeteryMapLocation {
  contractPlotId: string;
  physicalPlotId: string;
  state: 'placed' | 'unplaced' | 'terminated';
  status: 'vacant' | 'reserved' | 'contracted';
  contractorName: string | null;
  period: string;
  sectionTitle: string;      // 地図の区名。未登録なら台帳の区名
  plotNumber: string;
  displayNumber: string | null;
  frameIds: string[];        // placed の時だけ
  sectionKey: string | null; // placed は枠の区、unplaced は areas で一つに決まる区
  facility: boolean;
  plotMapId: string | null;  // 施設の区画図
  burialDue: boolean;        // 合祀の予定日を過ぎた（当日を含む）
}
```

- [ ] **Step 1:** 失敗するテスト: 1枠／2枠／施設／未登録で区が一つ／未登録で区が複数→`sectionKey: null`／解約済みは枠を返さない／合祀の予定日が昨日・今日・明日・なし／削除済み→null／削除された枠は数えない
- [ ] **Step 2:** FAIL を見る → **Step 3:** 実装 → **Step 4:** PASS

### Task 3: 窓口をつなぐ（裏側）

**Files:** Modify `src/validations/cemeteryMapValidation.ts`, `src/plots/controllers/cemeteryMap.ts`, `src/plots/plotRoutes.ts`。Test: `tests/plots/cemeteryMap.test.ts`, `tests/validations/` の並び

**Interfaces — Produces:**
- `GET /plots/inventory/cemetery-map/search?q=&page=`（`q` 1〜100文字、空白だけは400、`page` 1以上・省略時1）
- `GET /plots/inventory/cemetery-map/locate?contractPlotId=<uuid>`（無い契約は404）

- [ ] **Step 1〜4:** 200 / 400 / 404 / 500 と検証のテスト → FAIL → 実装 → PASS、`npx tsc --noEmit`

### Task 4: 画面の型・API・見本

**Files:** Modify `src/lib/cemetery-map/types.ts`, `sample.ts`, `src/lib/api/cemetery-map.ts`。Create `src/lib/cemetery-map/naming.ts`。Test: `src/__tests__/lib/cemetery-map/naming.test.ts`

**Interfaces — Produces:**
- 型 `CemeteryMapCandidate` `CemeterySearchResult` `CemeteryMapLocation`（Task 1・2 と同じ形）
- `searchCemeteryMap(q, page)`, `locateContractPlot(contractPlotId)`
- `plotNumberText({displayNumber, plotNumber}): string`（「72番」「番号なし」）
- `canPrintGuide(location): boolean`（`placed` かつ 空きでない）

### Task 5: 地図に印を付ける

**Files:** Modify `CemeteryMapCanvas.tsx`, `src/lib/cemetery-map/geometry.ts`。Create `CemeteryMapMark.tsx`。Test: `cemetery-map-canvas.test.tsx`, `geometry.test.ts`

**Interfaces — Produces:**
- `CemeteryMapCanvas` の追加 prop `mark: { key: string; frameIds: string[]; sectionKey: string | null } | null`。`key` が変わるとその場所へ動く
- `unionBounds(list: MapBounds[]): MapBounds`

- [ ] テスト: 複数の枠すべてに `data-marked-frame`／後から渡しても viewBox が動き印が中に入る／未登録は区の範囲だけ `data-marked-section`／同じ `key` の再描画では動かさない

### Task 6: 検索欄・候補・案内の欄・URL

**Files:** Create `CemeteryMapSearch.tsx`, `CemeteryLocationPanel.tsx`。Modify `CemeteryMapView.tsx`, `CemeteryFramePanel.tsx`, `plot-availability-management.tsx`。Test: `cemetery-map-search.test.tsx`, `cemetery-map-view.test.tsx`

**Interfaces — Produces:**
- `CemeteryMapSearch({ onPick(contractPlotId) })`
- `CemeteryLocationPanel({ location, error, onRetry, onPrint, onClose })`
- `CemeteryFramePanel` の追加 prop `onPrint(contractPlotId)`
- `CemeteryMapView` の追加 prop `initialLocateId: string | null`

- [ ] テスト: 1件でも自動で決めない／選ぶと `?locate=` が付き `?frame=` が消える・名前は URL にない／古い返事を捨てる／0件・失敗の文／未登録・解約済みは印刷ボタンなし／合祀の予定日過ぎは確かめるまで印刷できない

### Task 7: 区画詳細に「地図で見る」

**Files:** Modify `src/components/plot-detail-view.tsx`。Test: 既存の区画詳細テストの並び

- [ ] `/plot-availability?locate=<契約の番号>` へのリンクがあり、スマートフォンでも隠れない

### Task 8: 「お墓のご案内」

**Files:** Create `src/lib/cemetery-map/guide.ts`, `GraveGuideSheet.tsx`, `GraveGuideDialog.tsx`, `src/lib/print-svg.ts`。Test: `src/__tests__/lib/cemetery-map/guide.test.ts`, `grave-guide.test.tsx`

**Interfaces — Produces:**
- `fitBox(bounds, box): { x, y, w, h, scale }`（縦横比を保って枠に収める）
- `aroundView(bounds, aspect): MapBounds`（お墓のまわり）
- `fitText(text, width, max): number`（字の大きさ mm）
- `GraveGuideSheet({ map, location, plotMap, showName, printedOn })` → `<svg viewBox="0 0 210 297">`
- `GraveGuideDialog({ map, location, onClose })`
- `printSvg(svg: SVGSVGElement, title: string): boolean`（窓を開けなければ false）

- [ ] テスト: 契約者名・区・番号・霊園名・印刷日が入る／「名前を入れない」で名前が消える／区画図にほかの家の名字と状態の言葉が入らない／区画図の注意書き／位置が見つからない時は建物のまわりの地図／点線の範囲と拡大図の範囲が同じ／矢印が地図の枠の中

### Task 9: 通しの確認

- [ ] 両リポジトリの全テスト・型・lint・整形
- [ ] 手元の環境で 1440px と 375px の画面、A4 の PDF が1ページであること、白黒でも印が分かることを見る
- [ ] 自分での最終レビュー（作った本人の見直しなので、その旨を報告する）
