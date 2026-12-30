# 霊園の地図 1/4: 地図データ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 現地の地図から、枠・番号・道・区の範囲を持つ `park.json` を作り、ユーザーが形を確かめられる絵にする。

**Architecture:** 現地の地図（画像）から枠を機械で取り出し、区ごとに番号を決め、元の地図との重ね合わせを目で見て直す。直しは区ごとのファイルに残し、何度でも同じ `park.json` を作り直せるようにする。描画は `park.json` だけを読む。

**Tech Stack:** Node.js 24（ES modules、`node:test`）、sharp、tesseract、playwright-core

**Spec:** `docs/superpowers/specs/2026-12-30-cemetery-map-design.md`

## 全体の分け方

設計書の「作る順番」に合わせ、計画を4つに分ける。1の形をユーザーが確かめてから、2以降の計画を書く。

1. 地図データ（この計画）
2. 見る: テーブル、取り込み、結びつけ、地図の表示、状態の色
3. 探す・印刷
4. 直す: 場所が未登録の一覧、枠の追加・分割

## Global Constraints

- 地図の画像・座標・番号の一覧はコード置き場（git）に入れない。置き場所は ワークスペース直下の `komine-map-data/`（git の外）。
- 機械が読んだままの番号は使わない。確かめられない枠は `label: null`。
- 推測で場所を置かない。読み取れない施設・目印は入れず、`missing` に名前を書く。
- 座標は元の地図の横幅を 2000 とした値。小数第2位まで。
- 台帳のデータは区名と番号だけを使い、名前は読まない。
- commit / push はユーザーが依頼したときのみ。
- 元のPDFは読むだけ。変更しない。

## Review Focus

- 同じ番号が1つの区に2つある: どちらにも決めず検査で止まる（元の図が本当に重複している場合だけ `allowDuplicate` に理由を書く）。
- 斜面の模様や文字の中の白い所が枠として残る: 区の範囲の外は捨て、中に残ったものは目で見て消す。
- 1つの大きな枠に複数の番号が書かれている（「27・28・29・30・33・35」）: 書かれた番号をすべて「・」でつなぐ。
- 番号が1つずれて並ぶ: 列の両端だけでなく、途中の番号も目で確かめる。
- 6と9、1と7の読み違い: 隣の番号とのつながりに合わないものを一覧に出す。

---

### Task 1: データの形と検査

**Files:**
- Create: `komine-map-data/tools/validate.mjs`
- Test: `komine-map-data/tools/validate.test.mjs`

**Interfaces:**
- Produces: `validatePark(park): string[]`（問題の一覧。空なら合格）
- Produces: `park.json` の形

```ts
type Pt = [number, number];
type Park = {
  version: 1; name: string; width: 2000; height: number;
  base: { kind: 'ground'|'lawn'|'slope'|'road'|'path'|'building'|'water'|'parking'; points: Pt[]; width?: number }[];
  landmarks: { label: string; at: Pt; angle?: number }[];
  sections: { key: string; period: string; title: string; outline: Pt[][]; labelAt: Pt; plotMapIds: string[] }[];
  frames: { sourceKey: string; kind: 'grave'|'facility'; sectionKey: string; label: string|null;
            corners: Pt[]; plotMapId?: string; unsellable?: boolean }[];
  missing: string[];
  allowDuplicate: { sectionKey: string; label: string; reason: string }[];
};
```

- [ ] **Step 1: 失敗するテストを書く。** 架空の小さな霊園を1つ作り、次を1つずつ確かめる: 正しいものは `[]`／同じ区の同じ番号は `重複`／`allowDuplicate` にあれば合格／枠の中心が区の範囲の外なら `範囲外`／角が4つでない `grave` は `角の数`／同じ `sourceKey` は `sourceKey`／枠どうしが小さい方の面積の3割を超えて重なれば `重なり`／無い区を指せば `区がない`
- [ ] **Step 2:** `node --test tools/validate.test.mjs` → FAIL
- [ ] **Step 3:** `validatePark` を実装する
- [ ] **Step 4:** 同じ命令 → PASS

### Task 2: 区の範囲と枠

**Files:**
- Create: `komine-map-data/sections.json`（区の範囲。目で見て決める）、`komine-map-data/tools/frames.mjs`、`komine-map-data/tools/overlay.mjs`

**Interfaces:**
- Consumes: 試作の `ocr.json`（枠の位置・大きさ・傾き・読んだ番号）
- Produces: `frames.raw.json`（`{sourceKey, sectionKey, corners, read, conf}[]`）
- Produces: `node tools/overlay.mjs <区>` → 元の地図に枠と番号を重ねた画像

- [ ] **Step 1:** 区の範囲を多角形で書き、全体図に重ねて見る。すべての区の印と番号の並びが正しい範囲に入ること
- [ ] **Step 2:** 範囲の中の枠だけを残し、`sourceKey` を `<区>:<x>:<y>` で付ける
- [ ] **Step 3:** 区ごとの枠数を、今の区画図の番号数と並べて出す。差の大きい区を次で見る

### Task 3: 番号を決める

**Files:**
- Create: `komine-map-data/tools/labels.mjs`、`komine-map-data/fixes/<区>.json`
- Test: `komine-map-data/tools/labels.test.mjs`

**Interfaces:**
- Produces: `orderRows(frames): Frame[][]`（同じ傾きの列にまとめ、列の中を並べる）
- Produces: `suspects(rows, known:Set<string>): Suspect[]`（隣と続かない、区の番号に無い、重複）
- Produces: `applyFixes(frames, fix): Frame[]`。`fix = { rows?: {near: Pt, labels: (string|null)[]}[], set?: {near: Pt, label: string|null}[], remove?: Pt[], add?: {corners: Pt[], label: string|null}[] }`。`near` から一番近い枠を選び、枠の大きさより遠ければ止まる

- [ ] **Step 1: 失敗するテストを書く。** 傾いた2列が2列になる／「1,2,8,4」の8が怪しいと出る／`near` が遠すぎると止まる／`rows` の数が枠の数と違うと止まる
- [ ] **Step 2:** `node --test tools/labels.test.mjs` → FAIL → 実装 → PASS
- [ ] **Step 3:** すべての区で、元の地図の拡大と重ね合わせを見比べ、直しを `fixes/<区>.json` に書く。確かめた区は `"checked": true`
- [ ] **Step 4:** `checked` でない区の番号は、組み立てで `null` になること

### Task 4: 道・芝生・建物

**Files:**
- Create: `komine-map-data/base.json`

- [ ] **Step 1:** 元の地図を拡大して、敷地・芝生・斜面・道・建物・池・駐車場の形を書く
- [ ] **Step 2:** 元の地図に半透明で重ね、道が枠に重ならず、元の道と合うことを見る
- [ ] **Step 3:** 名前が図に書かれた目印だけを `landmarks` に入れる。書かれていない建物は形だけ描く

### Task 5: 組み立てと、ユーザーに見せる絵

**Files:**
- Create: `komine-map-data/tools/build.mjs`、`komine-map-data/tools/render.mjs`、`komine-map-data/park.json`、`komine-map-data/確認用_霊園の地図.html`

**Interfaces:**
- Produces: `renderPark(park, {labels:boolean}): string`（SVG）

- [ ] **Step 1:** `node tools/build.mjs` → `validatePark` が `[]`。区ごとの枠数・番号あり・番号なしを出す
- [ ] **Step 2:** 今の区画図の番号・台帳の番号と突き合わせ、地図に無い番号を区ごとに出す
- [ ] **Step 3:** 拡大・移動できる確認用のページを作り、パソコンと375px幅で見る。元の地図と切り替えて見比べられること
- [ ] **Step 4:** ユーザーに、道・区の形・番号の抜けを見てもらう
