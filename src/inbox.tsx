import { useState } from "react";
import { api } from "./client.ts";
import { nick, validate, type Card } from "./card.ts";
import { Preview } from "./editor.tsx";
type Letter = { card: Card; nickname: string };
export function Report({ onDone, id }: { onDone: () => void; id?: string }) {
  const [reason, choose] = useState("privacy"),
    [error, set] = useState(false);
  return (
    <div>
      <select
        aria-label="通報理由"
        value={reason}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="privacy">個人情報</option>
        <option value="abuse">迷惑行為</option>
        <option value="other">その他</option>
      </select>
      <button
        onClick={() =>
          api("report", { reason, id })
            .then(onDone)
            .catch(() => set(true))
        }
      >
        通報して非表示
      </button>
      {error && "通報できませんでした"}
    </div>
  );
}
export function Inbox() {
  const [code, set] = useState(""),
    [error, msg] = useState(""),
    [letter, show] = useState<Letter>();
  async function receive() {
    show(undefined);
    try {
      if (code) {
        await api("claim", { code });
        set("");
      }
      const v = await api("receive");
      show({ nickname: nick(v.nickname), card: validate(v.card) });
      msg("");
    } catch (e) {
      msg(
        e instanceof Error && e.message === "WAIT"
          ? "元旦の配達までお待ちください。"
          : e instanceof Error && e.message === "DELAYED"
            ? "配達が遅れています。時間を置いてお試しください。"
            : "受け取れる年賀状がありません。コードや配達状況をご確認ください。",
      );
    }
  }
  return (
    <article>
      <h2>届いた年賀状</h2>
      <label>
        受取コード（同じ端末では空欄で受け取れます）
        <input
          type="password"
          autoComplete="off"
          maxLength={64}
          value={code}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button onClick={receive} className="primary">
        郵便を開く
      </button>
      <p role="status">{error}</p>
      {letter && (
        <>
          <h2>差出人　{letter.nickname}</h2>
          <Preview card={letter.card} />
          <Report
            onDone={() => {
              show(undefined);
              msg("通報を受け付けました");
            }}
          />
        </>
      )}
      <hr />
      <button
        onClick={async () => {
          try {
            if (code) {
              await api("claim", { code });
              set("");
            }
            await api("withdraw", {});
            msg("掲載同意を撤回しました");
          } catch {
            msg("撤回できませんでした");
          }
        }}
      >
        自分の展示同意を撤回
      </button>
    </article>
  );
}
export function Gallery() {
  const [entries, set] = useState<(Letter & { id: string })[]>([]),
    [cursor, next] = useState(""),
    [error, msg] = useState("");
  async function load() {
    try {
      const d = await api("archive?cursor=" + encodeURIComponent(cursor));
      for (const v of d.entries) {
        validate(v.card);
        nick(v.nickname);
      }
      set(d.entries);
      next(d.cursor);
      msg(d.entries.length ? "" : "展示作品はありません。");
    } catch {
      msg("展示は現在ご覧いただけません。");
    }
  }
  return (
    <article>
      <h2>年賀状展</h2>
      <p>追加審査と掲載同意のある作品です。</p>
      {entries.map((l) => (
        <section key={l.id}>
          <h2>{l.nickname}</h2>
          <Preview card={l.card} controls={false} />
          <Report
            id={l.id}
            onDone={() => set(entries.filter((x) => x.id !== l.id))}
          />
        </section>
      ))}
      {cursor !== null && (
        <button onClick={load}>{cursor ? "次の作品" : "作品を見る"}</button>
      )}
      {error}
    </article>
  );
}
