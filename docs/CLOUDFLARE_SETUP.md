# Cloudflare セットアップ（初心者向け）

このガイドは2026-12-27時点の設計資料。Cloudflare製品・料金・CLIは変化するので、実行時の公式ドキュメントを確認すること。
コマンドは例で、Codexにプロジェクト内で実際の設定と一致させるよう指示する。本番リソース作成、料金契約、公開、DNS変更は事前に承認を得る。アカウント・契約は利用条件に沿い、必要なら成人責任者が管理する。

## 1. まず理解する
- Workers: APIの実行環境。自宅サーバーの常時公開を必要としない。
- Static Assets: HTML、JS、CSS、素材をCloudflareから直接配信。APIだけWorkerを起動。
- D1: SQLite互換のデータベース。投稿/受取/割当の索引、重複排除、イベント状態。
- R2: S3互換オブジェクトストレージ。カードJSONや管理済み素材をprivate保存。公開URLにしない。
- Queues: 非同期審査ジョブ。P0では必要性を比較し、outboxを使う。キューは再実行が起こり得る。
- Turnstile: BOT対策。サーバー検証まで実装する。
- WAF / Rate Limiting: リクエストの制御。使えるルール数・機能は適用プランを確認。
- Workers Secrets: APIキーやHMAC鍵。VITE_等の公開ビルド変数に入れない。

## 2. ローカル開発
1. Node.js LTS と npm と Git をインストール。
2. ZIP内の指示を使ってCodexにプロジェクトを構築させる。以下はその後の例。
```sh
node --version
npm --version
git --version
npm install
npx wrangler --version
```
新規プロジェクトを自分で作る場合はCloudflareの公式React/Vite手順を参照。既にCodexが雛形を生成した場合はcreate-cloudflareで上書きしない。
- CLIはプロジェクトにバージョン固定して利用。Wranglerと新しいCloudflare CLIを同時に無計画に混用しない。
- npm scriptsとして dev, build, typecheck, lint, test, test:e2e を用意。
- D1/R2/QueuesのローカルエミュレーションにはWranglerを使用。既存プロジェクトのバインディングと一致させる。
- ローカルSecretsは .dev.vars（Git除外）。本番Secretsと分ける。
- .gitignoreに .dev.vars*, .env*, .wrangler/、生成物を追加。必要な例ファイルは値を空にしてコミット。
- ローカル審査アダプターは合成データだけで動かし、本番モードでは拒否する。

## 3. アカウント作成とログイン（承認後）
1. https://dash.cloudflare.com/ を開き、利用条件に沿ってアカウントを用意する。二段階認証を設定。
2. Cloudflareの有料機能を有効化する前に、現行料金・支払責任・予算を確認。
3. ローカル端末で次を実行し、ブラウザで正しいアカウントの認可を行う。
```sh
npx wrangler login
npx wrangler whoami
```
共有端末やCIには広いアカウント権限を置かない。CIを使うなら対象リソースに絞ったAPIトークンを設定。

## 4. stagingリソース初期化
最初はstagingだけ。環境名とリソース名は実際の設定と一致させる。
```sh
npx wrangler d1 create nenga-2027-staging
npx wrangler r2 bucket create nenga-2027-staging-cards
# Queueを採用した場合のみ:
npx wrangler queues create nenga-2027-staging-moderation
npx wrangler queues create nenga-2027-staging-moderation-dlq
```
D1コマンドの出力にあるdatabase_idを控え、設定ファイルのstagingバインディングに記入する。IDは秘密鍵とは違うが、環境取り違え防止のため正確に管理。

### 設定例（wrangler.jsonc、要調整）
```jsonc
{
  "name": "nenga-2027-local",
  "main": "src/worker/index.ts",
  "compatibility_date": "2026-12-27",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "vars": { "EVENT_ID": "nenga-2027", "ENVIRONMENT": "local", "SUBMISSION_ENABLED": "false" },
  "d1_databases": [{
    "binding": "DB", "database_name": "nenga-local",
    "database_id": "00000000-0000-0000-0000-000000000000",
    "migrations_dir": "migrations"
  }],
  "r2_buckets": [{ "binding": "CARDS", "bucket_name": "nenga-local-cards" }],
  "env": {
    "staging": {
      "name": "nenga-2027-staging",
      "vars": { "EVENT_ID": "nenga-2027", "ENVIRONMENT": "staging", "SUBMISSION_ENABLED": "false" },
      "d1_databases": [{ "binding": "DB", "database_name": "nenga-2027-staging", "database_id": "<CREATE結果のID>", "migrations_dir": "migrations" }],
      "r2_buckets": [{ "binding": "CARDS", "bucket_name": "nenga-2027-staging-cards" }]
    }
  }
}
```
これは構成例: 現行Wranglerでサポートされるcompatibility_date、assets継承、バインディング、ローカルIDを確認する。staging/prodの非継承設定を明示し、--env指定漏れが本番へ接続しないようにする。/api と /api/* の取り扱いをテストし、必要なら両方をルーティング設定に含める。Queue採用時はstaging/prodごとにproducer/consumer、retry、DLQを明示する。

### DB migrations
```sh
npx wrangler d1 migrations list nenga-local --local
npx wrangler d1 migrations apply nenga-local --local
# staging事前確認後だけ
npx wrangler d1 migrations list nenga-2027-staging --env staging --remote
npx wrangler d1 migrations apply nenga-2027-staging --env staging --remote
```
名前やbinding指定は実際のCLIのコマンドヘルプに合わせる。初期migrationは空DB向け。既存データの変更前にバックアップ/復元を確認し、破壊的migrationには承認を取得。

### Secrets
```sh
npx wrangler secret put RECEIPT_HMAC_KEY --env staging
npx wrangler secret put TURNSTILE_SECRET_KEY --env staging
# 適切な審査サービスの資格情報がある場合に限り、その秘密を設定
```
セッション用、コード用、用途分離する秘密はCSPRNGで生成。値をログ、シェル履歴、チャット、Gitに貼らない。必要変数の一覧をコードが起動時に検証する。

## 5. Turnstileと地理・レート制限
1. ダッシュボードのTurnstileからWidgetを作る。stagingで使う正確なhostnameを登録。公式のテスト用キーはローカル/テストだけ。
2. Site key（公開可能）をクライアント設定に、Secret keyはWorkers Secretsに。
3. Submit APIでSiteverifyに検証を送信し、successと想定hostname/actionを確認。トークンは単回利用で5分の有効期限（公式仕様）。エラー時は投稿を受け付けない。
4. WAFが利用可能な対象ドメインなら、POST投稿への国条件・レート制限を設定する。Workersでも同じポリシーを強制し、workers.dev等の別経路を閉じる/同様に保護する。
5. 国条件は信頼済みの ip.src.country / Worker request.cf.country を用いる。日本と判定されない投稿を制限する機能を任意オン。旅行中の検証はstagingに限りテスト設定を用いる。受取・閲覧は原則自由。
6. VPN/proxy判定・Bot Managementはプランと条件を確認。検出が万能だと考えず、匿名セッション、challenge、レート制限、DB一意制約、受付上限を多層化。

## 6. staging起動と公開確認
```sh
npm run build
npx wrangler dev
# ローカル確認後、承認されたstagingへ
npx wrangler deploy --env staging
```
出力されたstaging URLで、合成データだけを使って動作確認。
- 静的ファイルは直接配信、APIはJSON。
- R2設定のPublic accessを無効とし、公開r2.devやカスタム公開ドメインを割り当てない。
- 受取API、管理操作、期間制限、投稿APIを直接検査。
- VALIDATION.mdの全工程とリハーサル。観測は件数・エラー・CPU等のみ。本文やコードをログに残さない。

## 7. 本番（公開承認を得た後）
1. stagingと別のD1、R2、Queues、Turnstile、Secretsを専用名で新規作成。
2. wrangler.jsoncのproduction環境を作成。ステージングのリソースIDを流用しない。
3. productionのマイグレーションをdry-run相当の事前レビューで確認し、承認後適用。
4. 最初のdeployは受付OFF。機密データなしでスモークテストし、成人責任者が安全体制を確認。
5. ドメインを追加するならCloudflare管理下のzoneで Workers Custom Domains を使う。既存の自宅サーバーや他サイトのDNSレコードを移行・変更しない。衝突がないサブドメインを選ぶ。
6. 独自ドメインが動くこと、workers.dev等の別入口で保護を迂回できないことを確認。
7. 受付上限、予算、審査処理速度を確認し、承認して受付開始。
8. 以後、docs/OPERATIONS.mdに従う。

## 8. 費用の管理（静的配信優先、画像はMVP端末内）
料金表の数字をハードコードしない。実際のプラン/期間/地域の公式値で計算する。
集計式:
- Worker: API総リクエスト数 × 単価、CPU時間と月額基本料（該当プラン）。
- D1: 読み書きした行数 × 単価、ストレージ。indexとクエリで全表scanを避ける。
- R2: ストレージGB-month（保管日数で按分される形を確認）、Class A書込/list、Class B読取。R2のインターネットへのegressは原則無料だが、関連サービスは個別料金。
- Queues: メッセージ処理単位、再試行とDLQ、ジョブ分割。外部審査の料金は別。
- Turnstile: FreeプランのWidget制約等を確認（公式のFree: 20 widgets、challenges unlimited）。
- 静的アセットにAPI用のworker実行を重ねない。配達の個別APIは共有キャッシュ不可。統計などだけ集約キャッシュ。
- 2026年末の開発/運用と2027年1月の運用が請求・無料枠の期間をまたぐ場合を考慮。
- D1の公式制限（確認時: 1DB Free 500MB / Paid 10GB、Free全体5GB、1行2MB）。本文R2分離はこの上限回避にもなる。
- D1 Time Travelの保持期間（確認時: Free 7日/Paid 30日）。閉鎖直後に復元不能とは約束しない。
- ステージング、本番、審査、ドメイン、ログの総額を予算表に含める。
- 支出アラートは停止保証ではない。受付上限、停止フラグ、レート制限を自前で準備。

仮に平均JSON 4KiBの場合: 1万件 約39.1MiB、10万件 約390.6MiB、100万件 約3.81GiB。R2のB読取は配達取得の回数で増えるためリロードや再試行を含める。任意画像は初期アップロードOFFなので、その画像ストレージ・転送・審査原価はMVPには発生しない。自作端末内PNGはサーバーの生成費用なし。

## 9. 公式資料
- Workers Static Assets: https://developers.cloudflare.com/workers/static-assets/binding/
- SPA routing: https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/
- React: https://developers.cloudflare.com/workers/framework-guides/web-apps/react/
- Wrangler configuration: https://developers.cloudflare.com/workers/wrangler/configuration/
- Custom Domains: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- D1 getting started: https://developers.cloudflare.com/d1/get-started/
- D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- D1 pricing: https://developers.cloudflare.com/d1/platform/pricing/
- D1 Time Travel: https://developers.cloudflare.com/d1/reference/time-travel/
- R2 pricing: https://developers.cloudflare.com/r2/pricing/
- R2 getting started: https://developers.cloudflare.com/r2/get-started/
- Queues: https://developers.cloudflare.com/queues/get-started/
- Queues pricing: https://developers.cloudflare.com/queues/platform/pricing/
- Turnstile validation: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- Turnstile plans: https://developers.cloudflare.com/turnstile/plans/
- WAF country: https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/ip.src.country/

審査サービスの検討時には対象コンテンツの適切な取り扱いに関する提供者の規則を成人責任者が確認する。一般モデレーションと専門安全対応は異なる。一般サービスを無条件に未知画像へ適用する設計はしない。
提供者の説明例: https://developers.openai.com/api/docs/guides/moderation
