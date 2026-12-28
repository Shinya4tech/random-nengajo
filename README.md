# ひつじ郵便局
Node 24.22.3 と npm 11。ルートで npm ci、npm run dev（ビルド後に127.0.0.1の3000番で起動）。変更時は再起動。合成専用。npm run build、npm run typecheck、npm run lint、npm test。実データ・本番鍵は禁止。

## ローカル演習
- 作業ディレクトリはリポジトリ直下。Linux、Chromium（/usr/bin/chromium）、Nodeは.nvmrc参照。npmのキャッシュは.local/npm。npm run dev はViteで静的ファイルを生成し、NodeのローカルサーバーとMiniflareのAPI・審査Worker、D1・非公開R2を起動する。起動時にmigrations/001.sqlを適用。認証設定不要。ローカルの状態と鍵は.localに残る。スキーマは新規DB向け。
- まず npm run build の後、**npm run rehearse** で独立した一時環境に2人分を投稿して閉鎖まで自動演習する。繰り返し可能。npm run browser は編集操作・画像・下書き・PNGをChromiumで確認。npm run load は一時環境で100/1000/10000件を測定する。テスト画面と合成メタデータは.local配下に保存。
- 手動では演習開始時刻は2026年12月31日08時JST。別ブラウザプロファイル2つで合成の交換用カードを作り、3つの必須項目を確認して投稿。受取コードを控える。自由制作の文章・画像や下書きは送信されない。演習時計は管理操作で進める。画面のカウントダウンは表示用で、移動後に再読み込みして同期する。
- npm run dev を起動したまま別ターミナルから以下を実行。管理は同一OS利用者のUnixソケットだけ。時刻は巻き戻せない。各操作の詳細は docs/OPERATIONS.md 参照。

```sh
npm run admin -- status
npm run admin -- clock cutoff --apply
npm run admin -- export
npm run admin -- fixture
npm run admin -- import
# unknown, duplicates, missing, invalid, stale がすべて0であること
npm run admin -- import --apply
npm run admin -- clock seal --apply
npm run admin -- assign
npm run admin -- assign --apply
npm run admin -- clock delivery --apply
```

受取画面で郵便を開く。別端末ではコードを入力。展示に同意した既定名の作品がある場合、clock archive --apply、その後 exhibit と exhibit --apply で掲載を確認する。実データ禁止。

## 配布・運用の境界
- 画面はハッシュルーティング。APIはsrc/api.ts、純粋検証はsrc/card.ts、描画はsrc/render.ts、管理はops、試験はtests。各工程は docs/PROGRESS.md、制限は docs/RELEASE_REPORT.md に記録。
- 山・羊・初日の出は独自Canvas図形。Noto Serif JP / Noto Sans JP はFontsource 6.0.0の400、SIL OFL 1.1。ロックファイルが配布物の整合性を固定。ライセンスはpublic/licenses.txt。同梱の書体以外の絵文字等は環境差あり。
- stagingは未接続。docs/CLOUDFLARE_SETUP.mdの例は将来用。現状のコードはproduction/stagingを拒否する。隔離されたバインディング、実審査・認証・予算・成人責任者、承認が整い、別途実装・レビューした後にのみstaging演習に進める。公開コマンドは用意していない。
