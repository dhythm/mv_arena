# 画像素材生成ログ：`逆光メトロノーム`

- **使用モデル**：`gemini-nano-banana-2.1`（Gemini API `v1beta/models/gemini-nano-banana-2.1:generateContent`、Display Name: `Nano Banana 2.1`）
- **料金目安**（公式情報確認値）：約 \$0.0336〜\$0.0756 / 枚（1K〜4K 標準ティア）
- **総生成枚数**：**15枚 / 上限20枚**（不採用 0枚、採用 15枚＝設定画1枚＋透過キャラ12枚＋背景2枚）
- **人物切り抜き手法**：本編3色（`#0B1026` / `#F4F5F0` / `#FF3333`）と一切重ならない単色グリーンバック（`#00FF00`）で人物を生成し、`scripts/process_sprites.py` による決定論的クロマキー＋緑エッジデスピル＋1pxフリンジ除去で透過PNG化。全12枚を藍・朱・白の3色背景上で合成目視確認済み。

---

## 生成一覧・採否

| # | ID / 出力ファイル | 比率 | 参照画像 | 役割・差分内容 | プロンプト保存先 | 採否・所見 |
|---|---|---|---|---|---|---|
| 01 | `assets/raw/01_char_sheet.png` | 16:9 | なし | 主人公ミナト設定画（全身・横顔・正面） | `assets/prompts/01_char_sheet.txt` | **採用**（以後の全人物生成の基準参照） |
| 02 | `assets/sprites/minato_stand_base.png` | 3:4 | `01_char_sheet` | 立ち姿（目開・口閉・Aメロ基本） | `assets/prompts/02_minato_stand_base.txt` | **採用**（透過75.2%、設定画と完全一致） |
| 03 | `assets/sprites/minato_stand_sing.png` | 3:4 | `01_char_sheet`, `02` | 立ち姿・**口開歌唱差分** | `assets/prompts/03_minato_stand_sing.txt` | **採用**（透過75.2%、02と位置完全一致） |
| 04 | `assets/sprites/minato_stand_blink.png` | 3:4 | `01_char_sheet`, `02` | 立ち姿・**瞬き目閉差分** | `assets/prompts/04_minato_stand_blink.txt` | **採用**（透過75.3%、02と位置完全一致） |
| 05 | `assets/sprites/minato_reach_down.png` | 3:4 | `01_char_sheet` | Bメロ見上げ（腕下げ待機） | `assets/prompts/05_minato_reach_down.txt` | **採用**（透過44.6%、迫力ある構図） |
| 06 | `assets/sprites/minato_reach_grab.png` | 3:4 | `01_char_sheet`, `05` | Bメロ・**右腕伸長＆叫び口開差分** | `assets/prompts/06_minato_reach_grab.txt` | **採用**（透過43.6%、05と胴体一致し腕のみダイナミックに伸長） |
| 07 | `assets/sprites/minato_closeup_closed.png` | 1:1 | `01_char_sheet` | 正面ドアップ（目閉・口閉） | `assets/prompts/07_minato_closeup_closed.txt` | **採用**（透過47.7%、端正な造形） |
| 08 | `assets/sprites/minato_closeup_open.png` | 1:1 | `01_char_sheet`, `07` | 正面ドアップ・**目見開き（朱の瞳光）＆叫び口開差分** | `assets/prompts/08_minato_closeup_open.txt` | **採用**（透過47.6%、07と完全レジストレーション） |
| 09 | `assets/sprites/minato_chorus_run1.png` | 4:3 | `01_char_sheet` | サビ全身疾走ポーズ1 | `assets/prompts/09_minato_chorus_run1.txt` | **採用**（透過69.6%、コートの躍動感良好） |
| 10 | `assets/sprites/minato_chorus_run2.png` | 4:3 | `01_char_sheet`, `09` | サビ全身疾走・**腕振り上げ差分2** | `assets/prompts/10_minato_chorus_run2.txt` | **採用**（透過69.4%、09との拍切替で疾走感） |
| 11 | `assets/sprites/minato_outro_back.png` | 3:4 | `01_char_sheet` | アウトロ振り返り（静かな視線） | `assets/prompts/11_minato_outro_back.txt` | **採用**（透過66.5%、白背景と調和） |
| 12 | `assets/sprites/minato_outro_smile.png` | 3:4 | `01_char_sheet`, `11` | アウトロ・**微笑み＆歌唱口開差分** | `assets/prompts/12_minato_outro_smile.txt` | **採用**（透過66.6%、11と完全一致） |
| 13 | `assets/bg/bg_station_midnight.png` | 16:9 | なし | 遠景板1：真夜中の高架ホーム都市（人物なし） | `assets/prompts/13_bg_station_midnight.txt` | **採用**（3色統一・遠近感抜群） |
| 14 | `assets/bg/bg_dawn_horizon.png` | 16:9 | なし | 遠景板2：蛍光白の夜明け地平線と赤い太陽弧（人物なし） | `assets/prompts/14_bg_dawn_horizon.txt` | **採用**（3色統一・サビ解放＆アウトロに最適） |
| 15 | `assets/sprites/minato_chorus_slash.png` | 4:3 | `01_char_sheet` | サビ中景ヒーローポーズ（腕を振り抜く指揮スラッシュ） | `assets/prompts/15_minato_chorus_slash.txt` | **採用**（サビの見せ場バリエーション強化） |
