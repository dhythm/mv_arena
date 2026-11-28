# 画像生成の記録

- 手段：`codex exec`（codex-cli 0.172.0）に、組み込みの画像生成ツール `image_gen` で生成と保存を依頼（`scripts/gen_image.sh`）。
  Codex のログには「built-in `image_gen`」を使う旨が出ている。裏側の画像モデルの正確な ID は Codex の出力に表示されず、**未確認**。
- 参照：01 の設定画を以後のすべての人物画に添付（`-i`）し、「同じ人物・同じ服装・同じ絵柄」と指示した。03・04 は 02 を添付して「顔以外は変えない」編集として依頼した。
- 共通の絵柄指定（全枚の末尾に付けた）：
  `Art style: clean modern anime illustration with flat cel shading and crisp ink lines, printed in exactly three inks like a risograph poster: deep navy #141B3D, warm off-white paper #F2E9D8, vermilion #FF4B2B. No other hues. No text, no labels, no logos.`
- 生成枚数：**10枚 / 上限20枚**。全枚採用。各枚の指示文は `assets/prompts/`、Codex の返答とログは `assets/raw/*_reply.txt`・`*.log`。

| # | ファイル | 内容 | 参照 | 採否 | 使う場面 |
|---|---|---|---|---|---|
| 01 | `raw/01_charsheet.png` | キャラクター設定画（正面・横・背面・胸像・表情4種） | なし | 採用（以後の参照） | 映像には使わない |
| 02 | `raw/02_bust_open.png` | 胸像・目あき・口閉じ（透過） | 01 | 採用 | 屋上で空を見上げる、サビの寄り |
| 03 | `raw/03_bust_closed.png` | 02 の目を閉じた差分（透過） | 02, 01 | 採用 | まばたき、Pre の溜め |
| 04 | `raw/04_bust_sing.png` | 02 の口を開けて歌う差分（透過） | 02, 01 | 採用 | 歌の頭に合わせた口の開閉 |
| 05 | `raw/05_back_raise.png` | 背面・紙ひこうきを掲げる全身（透過） | 01 | 採用 | 屋上の背中、「背中を押した」 |
| 06 | `raw/06_throw.png` | 横向き・投げた直後の全身（透過） | 01 | 採用 | 「手を離したら」 |
| 07 | `raw/07_hands_letter.png` | 手紙を紙ひこうきに折る手元（透過） | 01 | 採用 | 「言葉を折った」 |
| 08 | `raw/08_smile_letter.png` | ひらいた手紙を持って笑う胸像（透過） | 01 | 採用 | 結び「君の文字」 |
| 09 | `raw/09_sky.png` | 夜空・雲・月の背景（不透過） | なし | 採用 | 全編の空 |
| 10 | `raw/10_sit_edge.png` | 屋上の縁に座り手紙を見る全身（透過） | 01 | 採用 | 冒頭の屋上 |

## 差分の使い方
- 02/03/04 は同じ構図で、腕と体は動かず顔だけが変わる。コードで拍と歌の頭に合わせて切り替える（まばたき＝03、歌う＝04）。
- 05（掲げる）→ 06（投げた後）を「腕」の差分として、投げる拍で切り替える。
- 手と顔以外の線（髪の毛先など）が差分間で少し描き直されている。切り替えは拍の頭で行い、風で揺れたように見せる。
