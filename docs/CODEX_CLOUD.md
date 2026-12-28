# Codex Cloudで一晩の自律開発を開始する

目的: 手元PCのスリープ中にCodexに実装・検証を進めさせ、翌朝は作業差分・テスト報告を確認する。Cloudタスクの最大稼働時間や全フェーズの完走は保証されない。

## 就寝前の準備
1. ZIPをGitHubの空リポジトリのルートへ展開。非公開リポジトリを推奨。
2. AGENTS.md、SPEC.md、GOAL.md、VALIDATION.md、START_HERE.md、docs/、prompts/ をすべてcommit/push。
3. Codex Cloudをdesktopまたはwebで開き、GitHub接続と対象リポジトリへの権限を確認。Cloud環境の作成・準備・テスト・publishを行う。
4. 環境の準備ではNode.js LTS、npm、Gitを利用可能にする。依存が生成前ならinstallを必須にせず、package.json/lockfileがある場合だけインストール。例:
   ```sh
   set -eu
   node --version
   npm --version
   git --version
   if [ -f package-lock.json ]; then
     npm ci
   elif [ -f package.json ]; then
     npm install
   fi
   ```
5. 開発に必要な依存パッケージの取得先を利用可能にする。まず必要なパッケージ配布先だけを許可し、実際のネットワーク・ワークスペース設定を確認する。E2E用ブラウザ実行環境や依存ライブラリが必要なら、環境準備で追加する。
6. Cloudflare本番の認証情報・Turnstile本番秘密・審査本番資格情報・未知の実投稿は入れない。Wrangler local、テストクロック、合成カードを利用。
7. Cloud環境が準備できたことを確かめ、対象ブランチで実装タスクを1件開始する。START_HERE.mdのマスタープロンプトを貼る。リポジトリ権限やアクセス制限を不必要に拡大しない。

## Codexが自律で実行する順序
- 00 設計を最小限で決め、01–05を縦断する。
- 02のテキスト5個、画像1枚挿入、縦書きの実機能、03のニックネーム/同意文書、04のバッチ審査管理クライアントを必須として実装。
- 06–07の追加機能と検証、08の書面・合成リハーサルまで進行。
- 毎フェーズのチェックポイントをdocs/PROGRESS.mdと安全なローカル差分/コミットに残す。テスト失敗は原因を調査し修正。
- 本番・有料契約・削除・DNS等は未承認で行わない。必要な外部依存がなければローカル実装を進める。
- 未完了の必須実装を省略して「完了」と記載しない。制限に達した場合は、次の再開位置、未達テスト、実行コマンドを明記。

## 起床後の確認と再開
1. 元のCloudタスクを開き、変更内容・テスト結果・docs/PROGRESS.md・docs/RELEASE_REPORT.mdを確認。
2. 同じタスクを続ける。新規タスクは別の作業環境となるため、未コミットの変更が引き継がれるとは限らない。
3. 必須のテスト失敗や未実施がある場合はSTART_HERE.mdの再開プロンプトを送る。
4. 確認・許可を得た変更だけソース管理に保存/PR化し、本番はdocs/CLOUDFLARE_SETUP.mdと運用ガイドで別に準備する。
5. OpenAIの公式Help Centerによれば、既定の保存VM状態の復元可能期間は最後のターン開始または再開から最大7日。重要な変更はリポジトリへ保存する。利用枠や機能可否は契約・ワークスペース設定に依存する。

公式情報（2026-12-28確認）:
https://help.openai.com/en/articles/20001545-using-codex-cloud
https://help.openai.com/en/articles/20001275-agentic-tools-in-chatgpt
