# 霊園の地図 ②見る Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 区画残数管理の最初に霊園の地図を出し、契約・予約・空きを台帳から計算した色で見せる。

**Architecture:** 地図の形はデータベースに取り込み、状態は開くたびに台帳から計算する。枠と物理区画の結びつきは純粋な関数で決め、取り込み・区画の登録・番号の変更のあとに差分だけ書き換える。画面は形と状態を別々に読み、SVG に描く。

**Tech Stack:** Express 5 / Prisma 7 / PostgreSQL / zod 4、Next.js 16 / React 19 / SVG。新しい部品（ライブラリ）は足さない。

**Spec:** `docs/superpowers/specs/2026-12-30-cemetery-map-design.md`

## Global Constraints

- 実データ（座標・番号・件数・名前）をコード、テスト、文書に入れない。テストは架空の小さな霊園を使う。
- commit / push / PR / 本番反映は、ユーザーの依頼があるまで行わない（スキルの Commit 手順より優先）。
- 結びつけに失敗しても、区画の登録は成功させる。
- `staff` の結びつきと、職員が作った・分けた枠には触れない。食い違う時は何も変えずに止め、一覧を出す。
- 地図の上に契約者名を書かない。`GET /status` に名前を含めない。
- 状態は色だけに頼らない。375px 幅で横にはみ出さない。

## Review Focus

1. 地図をまだ取り込んでいない本番（裏側を先に載せた直後）: 画面は「地図のデータがまだ入っていません」と出し、今までの表示は使える。
2. 同じ番号の枠・区画が 2 つある: どれとも結ばない。片方だけに色を付けない。
3. 状態だけ読めなくなった: 前の色を残さず、色なしにして理由を出す。
4. 指でつかんで動かした時: 離した所の枠を選んだことにしない。
5. 台帳から消された区画だけがつながる枠: 「空き」ではなく「台帳と未照合」。

---

### Task 1: 番号の書き方と結びつけの決まり（裏側）

**Files:** Create `src/plots/services/cemeteryMapMatching.ts` / Test `tests/plots/services/cemeteryMapMatching.test.ts`

**Produces:**
```ts
type MapSection = { key: string; areas: string[]; prefix?: string };
type MatchFrame = { id: string; kind: 'grave' | 'facility'; sectionKey: string; label: string | null; staffLinked: boolean };
type MatchPlot = { id: string; areaName: string; displayNumber: string | null; plotNumber: string; staffLinked: boolean };
labelParts(label: string): string[]
matchPlotsToFrames(sections, frames, plots): { links: Array<{ frameId; plotId }>; unplacedPlotIds: string[] }
```

- [ ] テスト: 「１０　３/４、11/4」と「10-3/4・11-1/4」が同じ / 「A-6・7」は A-6 と A-7 / 1対1で結ぶ / 同じ番号の枠2つ・区画2つは結ばない / 「20・21」は2枠とも残っている時だけ / 枠「18・19」に区画18と19 / 枠25に区画25/2は結ばない / 枠25/2に区画25/2は結ぶ / prefix「3.0-」/ 表示番号が空なら区画番号から区名を外す / `legacy-` は使わない / 番号が空の枠は使わない / staff の枠・区画は除く / 施設の枠は区の全区画
- [ ] 失敗を見る → 実装 → 合格

### Task 2: 状態の計算（裏側）

**Files:** Create `src/plots/services/cemeteryMapStatus.ts`、Modify `plotMapService.ts`（1件の決め方を共通の関数に出す）/ Test `tests/plots/services/cemeteryMapStatus.test.ts`

**Produces:** `overlayStatusOf(contracts): 'vacant'|'reserved'|'contracted'`（plotMapService）、`frameStatus(plotStatuses, unsellable): 'contracted'|'partial'|'reserved'|'vacant'|'unsellable'|'unlinked'`

- [ ] 設計書の表の5行と、売却不可（契約中があれば契約中優先）をテスト → 実装

### Task 3: テーブル・結びつけの保存・取り込み（裏側）

**Files:** Modify `prisma/schema.prisma`、Create `prisma/migrations/20261230000000_add_cemetery_map/migration.sql`、`src/plots/services/cemeteryMapLinkService.ts`、`src/plots/services/cemeteryMapImportService.ts`、`src/validations/cemeteryMapValidation.ts`、`src/scripts/importCemeteryMap.ts` / Test 同名

**Produces:**
```ts
relinkCemeteryMap(prisma): Promise<{ linked: number; added: number; removed: number; unplaced: number } | null>  // 地図がなければ null
relinkCemeteryMapSafely(prisma): Promise<void>  // 失敗はログだけ
importCemeteryMap(prisma, file, { dryRun }): Promise<ImportResult>  // 食い違いは CemeteryMapConflictError
```
- 同時に動いても崩れないよう、トランザクションの中で advisory lock を取る。
- 命令: `node dist/scripts/importCemeteryMap.js <file> [--apply]`。`--apply` がなければ書き込まない。件数だけ出す。
- [ ] テスト: 差分だけ足す・外す / staff を残す / 取り込み2回目は変化なし / なくなる枠に staff の結びつきがあれば止まり何も変わらない / 角が4つでない・番号の重なる source_key は断る

### Task 4: 窓口と、登録・変更のあとの結びつけ（裏側）

**Files:** Create `src/plots/services/cemeteryMapService.ts`、`src/plots/controllers/cemeteryMap.ts`、Modify `controllers/index.ts`、`plotRoutes.ts`、`createPhysicalPlot.ts`、`createPhysicalPlotsBulk.ts`、`createPlot.ts`、`updatePlot.ts` / Test `tests/plots/cemeteryMap.test.ts` ほか

- `GET /plots/inventory/cemetery-map` → `{ map: null } | { map: { id, name, width, height, base, updatedAt, frames[] } }`
- `GET …/status` → `{ statuses: Record<frameId, FrameStatus> }`
- `GET …/frames/:id` → `{ id, kind, sectionKey, sectionTitle, period, label, status, plots: PlotMapOverlayItem[] }`、なければ 404
- [ ] テスト: 名前が status に出ない / 404 / 結びつけが失敗しても 201

### Task 5: 画面の土台（API・フック・計算）

**Files:** Create `src/lib/cemetery-map/{types,look,geometry}.ts`、`src/lib/api/cemetery-map.ts`、`src/hooks/useCemeteryMap.ts` / Test 同名

- `useCemeteryMap(): { map, isLoading, error, statuses: Record|null, statusError, reload, refreshStatuses }`。60秒ごと・画面に戻った時に状態だけ読み直す。失敗したら `statuses` を null にする。
- 計算: 全体表示・拡大（指した所を中心に）・移動の範囲・枠の囲み・番号の置き方。

### Task 6: 地図の部品と、区画残数管理への組み込み

**Files:** Create `src/components/cemetery-map/{CemeteryMapView,CemeteryMapCanvas,CemeteryMapLegend,CemeteryFramePanel}.tsx`、Modify `src/components/plot-availability-management.tsx` / Test 同名

- 最初の表示を「霊園地図」にする。`?map=` がある時は今までどおり「区画別」。
- 選んだ枠を `?frame=` に持ち、台帳から戻った時に同じ場所を開く。

### Task 7: 通しの確認

- [ ] 手元の PostgreSQL に実物の地図を取り込み、2回目の取り込みで変化がないことを見る
- [ ] 契約・予約・解約・復活・登録・番号変更のあとの色を、裏側から画面まで通して見る
- [ ] PC と 375px、実物の枠数での動きの軽さを測る
- [ ] 両方の全テスト・型・lint・format

## Rulings

- 施設の枠は「互いに一つずつ」ではなく、その区の区画すべてと結ぶ — 施設の中の位置は地図に無いため — 違っていた時は、施設の色が「一部空き」に偏る。
- 結びつけは、登録のたびに全部の区で決め直す — 番号の変更は前の区にも影響するため。差分だけを書くので職員の結びつきには影響しない — 違っていた時は、登録が少し遅くなる。
- 地図の地の色は、暗い画面でも変えない — 紙の地図と同じ見え方にするため — 違っていた時は、色の組を足す。
