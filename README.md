# ShortFlow — Auto Scroll for Shorts, TikTok & Reels

YouTube Shorts・TikTok・Instagram Reels の3大ショート動画をハンズフリーで自動スクロール＆倍速固定できる、軽量・プライバシー重視の Chrome 拡張機能（Manifest V3）です。

## 主な機能（v1.0 無料版）
- **3大ショート動画 全対応**：YouTube Shorts / TikTok / Instagram Reels（サイトごとに ON / OFF 切替可能）
- **再生速度の固定**：`0.75x` / `1x` / `1.25x` / `1.5x` / `1.75x` / `2x` をワンクリックで固定（次の動画に切り替わっても維持）
- **2つの送りモード**
  - **動画終了後モード**：1回再生〜5回ループ後に自動で次の動画へ（倍速時でも取りこぼさない動的マージン付き）
  - **指定秒数モード**：5〜120秒で自動スキップ（一時停止中はカウント停止）
- **スマート一時停止**
  - コメント欄閲覧中・テキスト入力中・動画一時停止中は自動でストップ
- **見過ぎ防止タイマー**：10 / 15 / 30 / 60分で自動停止＆動画を一時停止
- **画面右下のミニボタン（HUD）＆ショートカット（`Alt + S`）**：倍速・残り時間も表示
- **日英バイリンガル対応**：Chrome の表示言語に合わせて自動切替

---

## 自分のPCの Chrome で試す手順（1分）
1. リポジトリから ZIP をダウンロードして解凍します（または `dist/shortflow-v1.0.0.zip` を解凍）。
2. Chrome でアドレスバーに `chrome://extensions/` と入力して開きます。
3. 右上の **「デベロッパー モード」** を ON にします。
4. 左上の **「パッケージ化されていない拡張機能を読み込む」** をクリックし、`extension` フォルダを選択します。
5. YouTube Shorts / TikTok / Instagram Reels を開いて動作を確認してください。

---

## 動作確認チェックリスト
- [ ] YouTube Shorts / TikTok / Instagram Reels それぞれで動画終了後に次へ送られるか
- [ ] 再生速度を `1.5x` や `2x` にしたとき、次の動画へ移っても速度が維持されるか
- [ ] コメント欄を開いている間・文字入力中に自動で一時停止するか
- [ ] `Alt + S` と画面右下ボタンで ON / OFF が切り替わるか
- [ ] 見過ぎ防止タイマー設定時に残り時間がカウントダウンされるか

---

## 関連ドキュメント・ストア提出素材
- ストア提出用ZIP：`dist/shortflow-v1.0.0.zip`
- スクリーンショット（1280×800）：
  - `store-assets/screenshot-1-overview-1280x800.png`
  - `store-assets/screenshot-2-handsfree-hud-1280x800.png`
  - `store-assets/screenshot-3-smart-privacy-1280x800.png`
- プロモタイル：
  - `store-assets/promo-small-440x280.png`（小プロモタイル 440×280）
  - `store-assets/promo-marquee-1400x560.png`（マーキー 1400×560）
- プライバシーポリシー（日英）：[docs/PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md)
- ストア申請文・審査回答メモ：[docs/STORE_LISTING.md](docs/STORE_LISTING.md)
- Pro版（有料化）機能ロードマップ：[docs/PRO_ROADMAP.md](docs/PRO_ROADMAP.md)
