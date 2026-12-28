# 07 — セキュリティ・負荷・リリース判定

参照: 全SPEC、全VALIDATION、Cloudflare setup、運用。
役割を切り替え、自分が作ったコードに対して独立した検証者として動く。

## 検証順
1. clean install/build/typecheck/lint/unit/integration/e2e。実行ログと失敗を記録。
2. 権限境界: 生コード、Cookie、個別受取、admin、R2、D1、期限、環境分離。全公開endpointで認可確認。クライアントの値に依存する判定を検索し修正。
3. 入力境界: バイト上限、サイズ、Unicode、未知キー、XSS、SQLパラメータ化、CSRF、CORS、Content-Type、CSP、no-store。無害なテスト入力。
4. スケール: synthetic datasets 100/1000/10000。段階的にローカルまたは許可済みstagingで負荷を測る。第三者サービスへ負荷をかけない。
5. 元旦の集中アクセスのp50/p95/p99、スループット、エラー、CPU、DB reads/writes、R2 ops/容量、審査速度、キュー滞留を記録。予算・受付上限と照合。
6. Playwright等、利用可能な手段で主要動線を通す。モバイルとデスクトップの視覚確認。必要ならデザインskill使用、独自UIの維持。
7. stagingでイベント時計を短縮した全工程のリハーサル。投稿、締切、seal、run、ready、配達、アーカイブ、閉鎖。異常ケースも実施。
8. 依存関係の脆弱性とライセンスを調査。修正後の回帰。
9. Cloudflare本番設定の差分レビュー、利用規約・プライバシー・出会い目的禁止・安全ガイドライン・必須同意、通報、成人責任者、審査provider live設定とmock排除、受付・配達停止スイッチ、予算・保持設定の確認。
10. 合格しないときはデプロイ/公開をしない。中核MVPに不要な機能を無効化し、再検証。

## 出力
- バッチ審査クライアントの合成E2E結果と、5テキスト・画像挿入・縦書き・ニックネーム同意の実機能テスト結果。
- docs/RELEASE_REPORT.md：全検証項目、PASS/FAIL/NOT RUN、具体的数値、未達、対処、Go/No-Go。
- docs/PROGRESS.md：要承認操作、実行予定コマンド、本番設定差分。
- README：開発・build・テスト・stagingの実行方法。

公開はユーザー承認後。08へ。
