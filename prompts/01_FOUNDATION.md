# 01 — 基盤、静的サイト、時刻制御

参照: AGENTS.md, SPEC.md §1/4/5/10, VALIDATION.md, 00の成果物。

## 実装
- 方式をADRで確定し、ライブラリとbuild/test scriptsを用意。Node版とlockfileを固定。
- 静的SPA、WorkerのAPI、shared domain、DB migration、R2 adapter、local test adapterを最小構成で整える。
- ホーム、制作、投稿確認、受取、終了画面のルーティングと仮UIを作る。未実装機能は機能名で表示、偽の参加者数や成功表示なし。
- デザイントークン（紙白、朱、墨等の候補）と共通コンポーネント。適切なデザインskillが利用可能なら読む。既存アプリを模写しない。
- EVENT_ID、受付時刻、配達時刻、終了時刻をサーバー設定に集約。test clockを注入可にする。
- GET /api/event、初期のGET /api/stats（空データは0）。SPA fallbackがAPIの404/500をHTMLにしない。
- APIエラー形式、body制限、認証Cookie/ヘッダー共通処理、秘密設定の型、環境分離。prodのmock拒否。
- local/stagingのCloudflare設定例と.gitignore。実行可能ならローカルエミュレータでDB migration。

## テスト
- clean install、build、typecheck、lint、unit。APIの形式、JST/UTC境界、HTMLとAPI routing、環境分離。
- 主要画面をモバイル幅とデスクトップ幅で確認。UIテストが利用可能でなければ未実施記録。
- productionがfalseで始まること、テスト秘密がリポジトリに入らないこと。

## 完了
npm等の実行コマンドをREADME、設定の変更点・既知問題をPROGRESSに記録。01が動いたら02へ。
