# 00 — 調査、実装計画、ADR

あなたは設計責任者兼実装担当。AGENTS.md, GOAL.md, SPEC.md, VALIDATION.md, docs/DECISIONS.md, docs/CLOUDFLARE_SETUP.md, docs/OPERATIONS.mdを読む。実装を始める前に以下を行う。

## 作業
1. ルート、既存ファイル、Git状態、Node/npm、利用可能な開発ツール・skillを確認。環境にないものを想定しない。
2. 推奨構成（React/Vite/TS + Worker Static Assets + D1 + private R2）と合理的な代替を比較。エディターのCanvas/SVG/DOM、既存の許可されたライブラリと自前実装も比較する。安全・制御・可搬性・時間を優先。
3. 2〜4日の短期計画を作る。公開可能な安全MVP、ローカルのみの機能、将来の機能を分ける。機能ごとの依存関係、見積・中止条件を表にする。
4. D1の整合性保証、R2のprivate access、受取code、投稿idempotency、締切レース、outbox、シャッフル、個別APIのキャッシュ、審査サービス未準備時のフォールバックなしを設計する。
5. 投稿件数 1k/10k/100k、平均・最大JSON、元旦10秒/60秒集中の負荷仮説と費用式を作る。数値は仮説と実測を区別。
6. 推奨ディレクトリ構造を提案。UI、domain、storage、worker routes、testsを独立させるが過剰なサービス分割はしない。
7. ライセンス確認と安全な審査責任者、Cloudflare本番権限の確認をブロッカーとして計画に入れる。
8. 技術判断をADRに記録。仕様の必須事項を変えず、曖昧な点は初期案を採用して理由を残す。不可逆事項はユーザー承認。

## 出力
- docs/IMPLEMENTATION_PLAN.md（順序、対象ファイル、テスト、依存、残り時間）
- docs/DECISIONS.mdのADR更新
- docs/PROGRESS.md（現状、次のフェーズ、ブロッカー）
- 初期のUI構成図とデータ流れ（テキストまたはMermaid）
- ローカル実行予定コマンド

## 完了条件
計画から着手でき、MVPの制約を見失わず、安全審査未準備の場合に公開できないことが明確。
まだ本番操作や実データ収集をしない。01へ進む。
