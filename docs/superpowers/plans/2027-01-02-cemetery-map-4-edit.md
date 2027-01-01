# 霊園の地図 ④ 直す Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 職員が画面の地図の上で、場所が未登録の区画に場所を決め、枠を足し、枠を分け、間違えたら元に戻せるようにする。

**Architecture:** 裏側は、地図全体のロック → 変更 → 自動の結び直し、を1つのトランザクションで行う編集用のサービスを足す。画面は、地図の部品に「下書きの枠を重ねる・動かす」だけを足し、操作ごとの欄を別の部品に分ける。

**Tech Stack:** 裏側 Express 5 / Prisma 7 / PostgreSQL / zod 4 / jest。画面 Next.js 16 / React 19 / Tailwind 3 / jest。

**Spec:** `docs/superpowers/specs/2026-12-30-cemetery-map-design.md`（④ 直す）

## Global Constraints

- 書き込みは operator 以上。見る・未登録の一覧は全員。
- 書き込みは、読んだときの枠の `updatedAt` を添える。違っていたら 409 で保存せず、読み直しを促す。
- 枠は完全には消さず、使わない印（`deleted_at`）を付ける。元からある枠は消せない。
- 地図の操作で台帳（区画・契約）は変わらない。
- 職員が決めた結びつき（`staff`）を自動処理が上書きしない。取り込みは職員が作った枠・分けた枠に触れない。
- 375px で横にはみ出さない。状態色は `StatusBadge`、地図の色は `MAP_COLORS`。
- 公開の置き場なので、現地の図の座標・番号・件数・お客様の情報を入れない。テストは架空の霊園。
- commit / push / PR はユーザーの依頼があるまで行わない（各 Task の Commit は省く）。

## 決めたこと

- **ほかの区画の場所を巻き添えで変えない。** 枠を足す・分ける・つなぎ直すと、番号が重なるなどして、関係ない区画の自動の結びつきが外れることがある。外れるものは、元の場所のまま `staff` として残す。
- 1つの枠に区画が既にある時は「いっしょにつなぐ」「入れ替える」を選ばせる。区画が既に別の場所にある時は移す（2つの枠にまたがるお墓だけ「今の場所も残す」）。
- 自動で結ばれたものだけを外す操作は作らない（番号が合うのですぐ結び直る）。違う区画をつなぐか、その区画を別の場所へ移す。
- 番号が変わった `staff` の結びつきを見つけるため、決めた時の区名と番号を `linked_as` に残す（列を1つ足す。空なら調べない）。
- 分ける元の枠には `edited_by` も入れる（取り込み直しで復活しないように）。元に戻す時は、取り込んだ枠なら空に戻す。
- 分けた枠をさらに分けた時は、内側から順に元に戻す。
- 足す枠の区は、区画の区が地図にあればその区、無ければ写した枠の区。案内の紙の区名は、枠の区に台帳の区名が含まれない時は台帳の区名を出す。

## Review Focus

- 使わない印の枠に残る `staff` の結びつきで、区画が「登録済み」扱いになり一覧から消える → 数えない（Task 1）
- 同じ番号の枠を足すと、元の枠の自動の結びつきが外れる → 元のまま残る（Task 2）
- 2人が同じ枠を同時に直す → 後の人は保存されず、読み直しの案内が出る（Task 2・6）
- 直した後に地図を読み直すと、見ていた場所と大きさが最初に戻る → 戻らない（Task 5）
- 分ける時に、契約中の区画の行き先を選び忘れる → 保存できず、番号を示す（Task 3・7）

---

### Task 1: 裏側 — 未登録の一覧と候補

**Files:**
- Modify: `prisma/schema.prisma`（`CemeteryMapFramePlot.linked_as String? @db.VarChar(200)`）、Create: `prisma/migrations/20270102000000_add_cemetery_map_linked_as/migration.sql`
- Modify: `src/plots/services/cemeteryMapMatching.ts`、`cemeteryMapLinkService.ts`、`cemeteryMapLocateService.ts`
- Create: `src/plots/services/cemeteryMapUnplacedService.ts`
- Test: `tests/plots/services/cemeteryMapMatching.test.ts`、`cemeteryMapLinkService.test.ts`、`cemeteryMapLocateService.test.ts`、`cemeteryMapUnplacedService.test.ts`

**Interfaces — Produces:**
- `findCandidates(sections, frames, plots): Map<plotId, { sectionKey: string | null; frameIds: string[] }>`（番号が同じ・一部が同じ・分数を除いた番号が同じ枠。最大6件）
- `isAreaOf(section: MapSection, areaName: string): boolean`
- `linkedAs(plot: { area_name; display_number; plot_number }): string`
- `listUnplacedPlots(prisma): Promise<UnplacedGroup[]>`、`UnplacedGroup { key, sectionKey, title, period, plots: UnplacedPlot[] }`、`UnplacedPlot { physicalPlotId, plotNumber, displayNumber, areaName, status, contractPlotId, contractorName, reason: 'unplaced' | 'check', frameIds }`（`check` の `frameIds` は今の枠、`unplaced` は候補）

- [ ] **Step 1:** 失敗するテスト: 「25/2」の候補が枠「25」／同じ番号の枠2つが両方候補／頭に区名の付く「A-25/2」も候補「25」／区が決まらない区画は `sectionKey: null`・候補なし
- [ ] **Step 2:** 失敗するテスト: 使わない印の枠に残る `staff` があっても区画が自動で結ばれる
- [ ] **Step 3:** 失敗するテスト: 一覧は結びついた区画を含まない／区ごとに地図の順／契約中→予約→空きの順、その中は番号順／`linked_as` と今の番号が違う `staff` は `check`／削除済み区画は出ない
- [ ] **Step 4:** 失敗するテスト: 枠の区に台帳の区名が無い時、場所の `sectionTitle` が台帳の区名
- [ ] **Step 5:** FAIL を見てから実装し、`npx jest tests/plots/services/cemeteryMap` が PASS

### Task 2: 裏側 — 場所を決める・枠を足す

**Files:** Create: `src/plots/services/cemeteryMapEditService.ts`、`tests/plots/services/cemeteryMapEditService.test.ts`。Modify: `tests/helpers/fakeCemeteryDb.ts`（結びつきの条件・select で枠と区画を引く）、`cemeteryMapService.ts`

**Interfaces — Produces:**
- `setFramePlots(prisma, frameId, { updatedAt, physicalPlotIds, keepOthers? }, staffId: number): Promise<{ frameIds: string[] }>`
- `addFrame(prisma, { sectionKey, label, corners, physicalPlotIds, keepOthers? }, staffId): Promise<{ frameIds: string[] }>`
- `CemeteryMapFrameDetail` に `updatedAt: string`、`undo: 'added' | 'split' | null`、`plots[].linkSource: 'auto' | 'staff'`、`plots[].needsCheck: boolean`

- [ ] **Step 1:** 失敗するテスト（`setFramePlots`）: 未登録の区画が `staff` で結ばれ `linked_as` と `created_by` が入る／別の枠にあった区画は移る／`keepOthers` で両方に残る／空にすると自動の結びつきに戻る／古い `updatedAt` は `ConflictError` で何も変わらない／無い枠は `NotFoundError`／無い区画は `ValidationError`／「6・7」の枠から6だけ移しても7はそのまま／枠の `updated_at` が進む
- [ ] **Step 2:** 失敗するテスト（`addFrame`）: `source_key` 空・`edited_by` 入りで作る／番号が合えば区画を選ばなくても自動で結ぶ／同じ番号の枠を足しても元の枠の結びつきは残る／地図の外・つぶれた枠・無い区は `ValidationError`
- [ ] **Step 3:** 失敗するテスト（詳しい内容の追加項目）
- [ ] **Step 4:** FAIL を見てから実装し PASS

### Task 3: 裏側 — 分ける・元に戻す

**Files:** Modify: `cemeteryMapEditService.ts`、`cemeteryMapImportService.test.ts`

**Interfaces — Produces:**
- `splitFrame(prisma, frameId, { updatedAt, parts: Array<{ label, corners, physicalPlotIds }> }, staffId): Promise<{ frameIds }>`（parts は2〜4）
- `undoFrame(prisma, frameId, updatedAt, staffId): Promise<{ frameIds }>`（分割なら元の枠、足した枠なら空）

- [ ] **Step 1:** 失敗するテスト（分ける）: 元の枠に使わない印、子に `parent_id`／つながっていた区画の行き先が無いと `ValidationError` で番号を示す／施設は分けられない／2つの枠にまたがる区画の、もう一方の枠は残る／取り込み直しても分けたまま
- [ ] **Step 2:** 失敗するテスト（元に戻す）: 足した枠は使わない印が付き区画は元へ／分割は兄弟ごと使わない印、元の枠と `staff` の結びつきが戻る／元からある枠は `ValidationError`／さらに分けた枠が残る時は `ConflictError`
- [ ] **Step 3:** FAIL を見てから実装し PASS

### Task 4: 裏側 — 窓口

**Files:** Modify: `src/plots/controllers/cemeteryMap.ts`、`controllers/index.ts`、`plotRoutes.ts`、`src/validations/cemeteryMapValidation.ts`、`tests/plots/cemeteryMap.test.ts`、`tests/plots/plotRoutes.test.ts`

`GET /unplaced`（全員）、`POST /frames` 201、`PUT /frames/:frameId/plots` 200、`POST /frames/:frameId/split` 201、`DELETE /frames/:frameId?updatedAt=` 200（operator 以上）。

- [ ] **Step 1:** 失敗するテスト: 経路・役割・入力の確認（区画は20件まで、角は4つ、`updatedAt` は日時、parts は2〜4）・エラーが `next` に渡る
- [ ] **Step 2:** 実装し PASS。裏側の全テスト・型・lint・prettier

### Task 5: 画面 — 地図の部品と通信

**Files:** Modify: `src/lib/cemetery-map/types.ts`、`sample.ts`、`geometry.ts`、`src/lib/api/cemetery-map.ts`、`src/hooks/useCemeteryMap.ts`、`components/cemetery-map/CemeteryMapCanvas.tsx`

**Interfaces — Produces:**
- `geometry.ts`: `moveQuad(quad, dx, dy)`、`turnQuad(quad, degrees)`、`resizeQuad(quad, widthRatio, heightRatio)`、`splitQuad(quad, count, axis: 'width' | 'height')`、`besideQuad(quad)`（隣の位置）
- api: `getUnplacedPlots`、`setFramePlots`、`addFrame`、`splitFrame`、`undoFrame`
- `useCemeteryMap().refreshMap(): Promise<void>`（地図を消さずに読み直す）
- Canvas props: `candidateIds?: string[]`、`drafts?: Array<{ key; corners; label }>`、`onDraftMove?(dx, dy)`

- [ ] **Step 1:** 失敗するテスト: geometry 5つ／`refreshMap` の間も地図が残る／地図が変わっても見ている範囲が変わらない／下書きを引っぱると地図の単位で動きが届き地図は動かない
- [ ] **Step 2:** 実装し PASS

### Task 6: 画面 — 未登録の一覧と、場所を決める・枠を足す

**Files:** Create: `components/cemetery-map/UnplacedPlotsPanel.tsx`、`PlacePlotPanel.tsx`、`AddFramePanel.tsx`。Modify: `CemeteryMapView.tsx`、`CemeteryFramePanel.tsx`、`CemeteryLocationPanel.tsx`、`create-vacant-plot-dialog.tsx`、`plot-availability-management.tsx`。Test: `__tests__/components/cemetery-map/cemetery-map-edit.test.tsx`

- [ ] **Step 1:** 失敗するテスト: 一覧に区ごとの件数／空き区画は切り替えで出る／区画を選び枠を押して「ここに決める」で保存し、地図の状態を読み直す／枠に区画がある時は2つのボタン／409 の時は読み直しの案内／候補を押すとその枠へ寄る／見るだけの人には決める操作が無い／「枠を足す」で隣の枠を写し、動かして保存／「場所が未登録です」の欄から始められる／空き区画の登録後「地図で場所を決める」から始められる
- [ ] **Step 2:** 実装し PASS

### Task 7: 画面 — 分ける・元に戻す・外す

**Files:** Create: `components/cemetery-map/SplitFramePanel.tsx`。Modify: `CemeteryFramePanel.tsx`、`CemeteryMapView.tsx`。Test: 同上

- [ ] **Step 1:** 失敗するテスト: 2・3・4つに分けた形が地図に出る／番号と区画を割り当てて保存／行き先の無い区画がある間は保存できない／「元に戻す」は確かめてから送る／`staff` の区画だけ「つなぎを外す」が出る／「確かめた」で印が消える
- [ ] **Step 2:** 実装し PASS。画面の全テスト・lint・build

### Task 8: 通しの確認

- [ ] 空のデータベースに最初からの更新を全部流し、架空の霊園で、場所を決める→枠を足す→分ける→元に戻す→契約の変化で色が変わる、を窓口を通して確かめる
- [ ] ブラウザ（PC と 375px）で同じ流れを操作し、画像を残す。本番と同じくらいの枠数で、直した後の読み直しが引っかからないことを見る
- [ ] `docs/` の地図の手引きに、直し方と取り消し方を足す（あれば）
