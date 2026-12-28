# 03 — 投稿・BOT防止・匿名受取権

参照: SPEC.md §1/3/4/5/6、VALIDATION B/C/D01。

## 実装
1. D1 migrationsとprivate R2 adapter。participants、submissions、receipts、outbox、idempotencyの一意制約・index。event_idで分離。
2. 匿名セッション発行。Cookieとdigest。GET /api/meに投稿済みboolと中立の状態のみ。
3. Turnstile challengeとSiteverifyをserver-sideに実装。本番のsecret、hostname/action検証、失効。テスト用アダプターはprodで利用不能にする。
4. レート制限と受付フラグ、任意の日本IP設定。識別にCookieだけを使わずサーバー一意制約。IPを人間の一意IDとみなさない。
5. POST /api/submit: Content-Type、実バイト数、構造、5テキスト/各300字、書字方向、許可枠、テンプレート、ニックネーム（既定「匿名さん」、20字）、必須文書同意と版、任意同意、challenge、idempotency、締切の順序を考え、安価な拒否を先に。最終コミットでも締切/受付条件を確認。
6. サーバーで承認済みテンプレートから正式v1を再構成、canonical hash。R2 stagedとDB確定をreconcileできるようにする。
7. 受取code 128bit以上、digest等、安全な同一request retry。コードをログ/URL/ローカルストレージに保存せず、最初の表示とCookie。紛失時の制約をUIで説明。
8. pending receipt、審査outbox。審査なしにactiveを作らない。
9. 拒否理由を細かく公開しない。投稿不成立、状態待ち、すでに投稿済み等は適切に通知。
10. 予備管理ツールは対象環境選択を必須にし、状態・カウントのみ扱う。公開APIから運用権限へ到達できない。

## テスト
B01〜B12, A15, C01〜C04/C07, D01/D02。並列重複、エラー、途中失敗、idempotency、締切、属性偽装、CSRF、ログ、未知画像のネットワーク・API拒否を検証。

## 完了
API契約、schema/migrations、認証の限界、レート基準、anon one-cardのDB保証を記録。04へ。

## 文書・同意（完了必須）
SPEC §12–13に従い、日本語の利用規約、プライバシー、安全/コミュニティガイドライン、問い合わせ・通報・削除/撤回案内の草案をリポジトリとWebサイトに実装。出会い・個別連絡目的禁止を明記。必須同意チェックは初期OFF、サーバーで文書版を確認し同意記録。氏名・住所・連絡先等をニックネームにも記載しないよう説明する。本番公開の前に成人責任者のレビューが必要。未確定の運営者情報は明示したプレースホルダーとする。

