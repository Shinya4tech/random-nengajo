import { useState } from "react";
import { nick, template, type Layout } from "./card.ts";
import { Preview } from "./editor.tsx";
import { api } from "./client.ts";
export function Rules() {
  return (
    <article>
      <h1>参加ルール</h1>草案 2027-01 ・
      合成データ専用。公開前に成人責任者と必要な専門家が確認します。
      <h2>利用規約</h2>
      季節の年賀状を匿名で交換します。匿名セッションごとに一通、一度限りで投稿後の変更や再抽選はできません。本人確認はなく、端末変更などにより一人一通を完全には保証できません。審査された有効な投稿だけが対象です。審査未完了・非承認・参加不足・障害・安全上の停止で届かないことがあります。受取コードを知る人は受取可能です。他の人に渡さず安全に控えてください。紛失時の再発行は保証できません。
      <h2>プライバシーポリシー</h2>
      交換、審査、不正対策のため、投稿文・仮名・同意版と日時・匿名Cookieの照合値・コードの照合値・通報・短期のアクセス指標を扱います。仮名でも本人が推測される場合があります。配達先には年賀状と仮名が届きます。自由制作の画像と下書きは端末内に残ります。共有端末ではサイトデータを消してください。任意掲載では仮名を含む作品を追加審査後に公開します。掲載撤回は受取画面から。配達済みの内容や他の人が保存したPNGは回収できません。
      <p>
        1月8日0時（日本時間）に終了。保持期間・委託先・削除日［未確定］。法令対応やバックアップのため即時完全削除を保証できません。
      </p>
      <h2>安全ガイドライン</h2>
      出会い目的、個別連絡、勧誘、性的内容、嫌がらせ、脅迫、差別、権利侵害、不正投稿を禁止します。本文にも仮名にも本名・住所・学校・SNS・連絡先・URLを入れないでください。返信、DM、検索、フォローはできません。
      <h2>通報・削除・お問い合わせ</h2>
      問題のある作品は受取画面や展示から理由を選び通報してください。表示を止め、成人責任者の専門体制で扱います。削除相談は運営者［未確定］・責任者窓口［未設定］へ。コードや画像は送らないでください。
      <p>
        <a className="link" href="#">
          ホームへ
        </a>
      </p>
    </article>
  );
}
export function Confirm({ a, open }: { a: Layout; open: boolean }) {
  const [name, set] = useState("匿名さん"),
    [consent, agree] = useState([false, false, false]),
    [archive, allow] = useState(false),
    [code, show] = useState(""),
    [busy, lock] = useState(false),
    [error, msg] = useState("");
  const retry = !!sessionStorage.getItem("retry");
  async function post() {
    lock(true);
    try {
      const nickname = nick(name);
      const idem = sessionStorage.getItem("retry") || crypto.randomUUID();
      sessionStorage.setItem("retry", idem);
      const { challenge } = await api("session", {});
      const r = await api("submit", {
        ...a,
        v: 1,
        nickname,
        archive,
        ranking: false,
        consent: {
          terms: consent[0],
          privacy: consent[1],
          safety: consent[2],
          version: "2027-01",
        },
        challenge,
        idem,
      });
      show(r.code);
      sessionStorage.removeItem("retry");
    } catch (e) {
      msg(
        e instanceof Error && e.message === "SUBMITTED"
          ? "投稿済みです。受取画面をご確認ください。"
          : "投稿を確認できません。名前・本文・受付状態を確認し、通信断なら同じ内容で再送してください。",
      );
    } finally {
      lock(false);
    }
  }
  if (code)
    return (
      <article>
        <h2>審査待ちです</h2>
        受取コードを安全に控えてください。再表示はできません。
        <p>
          <strong>{code}</strong>
        </p>
        <button
          onClick={() =>
            navigator.clipboard
              .writeText(code)
              .then(() => msg("コピーしました"))
              .catch(() => msg("手動で控えてください"))
          }
        >
          コピー
        </button>
        {error}
        <p>
          <a href="#receive">受取画面へ</a>
        </p>
      </article>
    );
  return (
    <div className="editor">
      <Preview card={template(a)} controls={false} />
      <section>
        <h2>投稿前の確認</h2>
        <label>
          差出人の仮名（20字以内）
          <input value={name} onChange={(e) => set(e.target.value)} />
        </label>
        <p>
          合成例のみ。本名・住所・学校・SNS・連絡先は禁止です。一度だけ投稿できます。審査未完了・非承認・参加不足・障害で届かない場合があります。コードを知る人は受け取れます。紛失時は復旧できません。
        </p>
        {["利用規約", "プライバシーポリシー", "安全ガイドライン"].map(
          (s, k) => (
            <label key={s}>
              <input
                type="checkbox"
                checked={consent[k]}
                onChange={(e) => agree(consent.with(k, e.target.checked))}
              />
              <a className="link" href="#rules" target="_blank" rel="noopener">
                {s}
              </a>
              に同意
            </label>
          ),
        )}
        <label>
          <input
            type="checkbox"
            checked={archive}
            onChange={(e) => allow(e.target.checked)}
          />{" "}
          任意・仮名も含めた作品展示に同意（保存済みPNGは撤回不可）
        </label>
        <p role="alert">{error}</p>
        <button
          className="primary"
          disabled={!consent.every(Boolean) || busy || (!open && !retry)}
          onClick={post}
        >
          {open
            ? "一通を投稿する"
            : retry
              ? "同じ内容で受取権を確認"
              : "受付終了"}
        </button>
        <a href="#edit">編集に戻る</a>
      </section>
    </div>
  );
}
