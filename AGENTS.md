# `mv_arena` 制作ガイドライン

## 1. 共通の動画制作テクニック（グローバルスキル参照）

動画・MV制作の共通手順・演出・実装・検証・Git運用のノウハウは、グローバルスキル **`video-production-craft`** に集約している。作業開始前に必ず以下を読み、作業フェーズに応じて該当の `references/*.md` を参照すること。

- **スキル名**：`video-production-craft`
- **Antigravity**：`~/.gemini/config/skills/video-production-craft/SKILL.md`
- **Claude Code / Codex**：`~/.agents/skills/video-production-craft/SKILL.md`
- **実体リポジトリ**：`~/local/video-craft-skills/skills/video-production-craft/`

※ 制作中に新しい汎用ノウハウ・不具合対策を得た場合は、このファイルに重複記載せず `~/local/video-craft-skills/` 側へ還元して全リポジトリへ反映する。

---

## 2. `mv_arena` 固有のルール（本リポジトリでの上書き条件）

以下は `video-production-craft` の一般カタログより優先される、`mv_arena` 独自の制約である。

### 作業場所と並行作業の隔離
- 複数インスタンスで並行制作を行うため、必ず **専用の作業フォルダ** を作成してその中で完結させる。
- 他のインスタンスのフォルダには干渉せず、参照もしない。

### 成果物仕様と制作方針
- **出力仕様**：1920×1080、30fps、60〜90秒、音声つき MP4（H.264 + AAC）。
- **動画生成AIは使わない**（`video-production-craft` に収録されている Dreamina / Seedance・Google Flow・Colab 動画生成は本リポジトリでは使用禁止）。静止画イラスト × コードの3D舞台（Three.js）× コードによる編集（Remotion・ffmpeg）で構成する。
- **使用可能な生成手段**：
  - 曲：Lyria 3.5（`GEMINI_API_KEY`）。日本語発音改善・歌入り編曲が必要な場合は ACE Music（`acemusic-v1.1` 等）。
  - 絵：Nano Banana（`gemini-nano-banana-2.1` 等）。難しい場合は GPT Image（`codex exec`）。
  - 3D・動き・編集：Remotion + Three.js + ffmpeg。
- **演出の必須要件**：モチーフ1つを3形態以上に変容させて使い切る／色は3色まで厳守／歌詞を絵の一部として動かす／拍に合わせる／サビで色・カメラ・密度を一段上げる／BPMや時間カウント等の制作管理UIを映像に入れない。

### 予算・承認・公開ルール
- **予算上限**：曲の生成は 3 回まで、画像生成は 20 枚まで。上限を超えそうな場合は停止して相談する。
- **認証情報**：`GEMINI_API_KEY` 等は環境変数または外部 `.env` から読み込み、表示・記録・複製・コミットしない。
- **公開禁止**：明示的な指示がない限り `git push`・公開・投稿は行わない。
- **Git コミット最小化**：再出力に必要なファイル（企画ドキュメント、採用済み最終素材、`timeline.json`、コード一式、`package-lock.json`）のみをコミットし、`out/`・`node_modules/`・自動複製される `video/public/`・中間素材は各フォルダの `.gitignore` で除外する。
