# PROGRESS — 開発記録

初期状態: クラウド改訂版の指示書のみ。現在はローカル合成演習を実装済み。本番はNo-Go。

| フェーズ | 状態 | 結果/次の作業 |
|---|---|---|
| 00 調査・計画 | 完了 | 12月28日 be476aa、git status clean、Node24.22.3 npm11.19.1 Chromium、計画・ADR22–24、次は01。専門審査未設定 |
| 01 基盤 | ローカル動作 | Miniflare 5設定エラー→4のmodulesと互換日修正。npm test 2件、build、typecheck、lint、node tests/browser.ts 390・1280幅。clean再検証は07、次02 |
| 02 エディタ | 実装 | node --test tests/card.test.ts 境界1件、npm run build、typecheck、node tests/browser.ts 390・1280で5文と画像の復元とPNG寸法確認。手動組版の差あり。次03 |
| 03 投稿 | 合成実装 | npm test 4件、10並列成功1、同一鍵再送、入力と締切、規約草案。実Siteverify接続・分散IP未検証。次04 |
| 04 審査 | 合成実装 | node --test tests/review.test.ts 成功。D1 export・署名検証・dry-run・再取込・タイムアウト3回でDLQ・孤児回収。管理はローカルソケット。次05 |
| 05 配達 | 合成実装 | node --test tests/delivery.test.ts 2件成功。0–1万cycle、D1中断再開、直前拒否・別端末・通報停止・破損拒否・閉鎖。次06 |
| 06 統計・公開 | 合成実装 | node --test tests/archive.test.ts 成功。時間集計・追加審査・同意撤回・終了確認。公平性未検証で投票OFF。次07 |
| 07 検証 | ローカル実施 | 12/12成功。ブラウザ2幅、負荷100〜1万、監査0件。詳細はRELEASE_REPORT.md。実環境は未検証。次08 |
| 08 運用 | ローカル演習済み | npm run rehearseで2件を投稿・判定・配達、展示から閉鎖、削除dry-runまで。手順はREADMEとOPERATIONS。外部操作なし |

## 07–08 検証と再開位置（2026-12-28、be476aa からの作業）
- 07. Miniflare 4経由では100件p95 1629ms、監査警告あり。5の互換設定に切り替えAPI・合成判定の2 Workerに分離。旧版1万件試験は中止。npm run load 再試験で1万件export 439ms、判定10085ms、取込と再試行8145ms、割当8340ms、400受取p95 116ms、失敗0件。締切競合テストのR2代替にdeleteがなく503になったため代替を修正し、期待する409と孤児ゼロを確認。
- npm ci --no-fund --no-audit → npm run build → npm run typecheck → npm run lint → npm test → npm run browser → npm run rehearse 成功。npm audit 既知0。別途 npm run dev と npm run admin -- status、deletion-plan を実機確認。再起動時に開発プロセスが残り3000番の競合が発生、起動したプロセスを停止後に再起動してOPEN・承認0を再確認。
- 08. ローカルJST 12/31 08時に独立2セッション、元旦前の受取409×2。23時締切、export 2、import dry-run予定2・異常0、反映2。23時20分に固定・READY 2。1/1配達、pause/resume、相手の仮名を双方確認。1/2同意済み既定名を展示、1/7結果期、1/8終了画面、削除dry-run 2件。永続の演習環境は初期受付状態を維持。
- クラウドのinstall_scriptとstart_skillを下書き保存。環境公開、別タスク復元、外部push、stagingや本番の操作は未実施。実装はローカルworkブランチ。リモートmainは初期キットのまま。
- 再開はリポジトリ直下で npm run build && npm run rehearse。その後 docs/RELEASE_REPORT.md のPARTIAL/NOT RUNを参照。任意投票は保留。実審査・実Turnstileの接続、運営責任と文書、クラウド料金・分散負荷、隔離stagingの確認前に公開不可。外部接続・有料契約・デプロイ・実削除には別途承認が必要。
