import { Inbox, Gallery } from "./inbox.tsx";
import { Confirm, Rules } from "./confirm.tsx";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Editor, Preview } from "./editor.tsx";
import { type Layout, template, initial } from "./card.ts";
import type { event } from "./event.ts";
import "@fontsource/noto-serif-jp/400.css";
import "@fontsource/noto-sans-jp/400.css";
import "./style.css";
import { api } from "./client.ts";
function Stats() {
  const [submitted, mark] = useState(false);
  const [data, set] = useState<{
    approved: number;
    buckets: { hour: number; n: number }[];
  }>();
  useEffect(() => {
    api("me")
      .then((d) => mark(d.submitted))
      .catch(() => mark(false));
    api("stats")
      .then(set)
      .catch(() => set(undefined));
  }, []);
  return data ? (
    <details>
      <summary>
        {submitted && "投稿済み　／　"}承認済みの年賀状　{data.approved} 通
      </summary>
      {data.buckets.map((b) => (
        <div key={b.hour}>
          {new Date(b.hour * 3600000).toLocaleString("ja-JP", {
            timeZone: "Asia/Tokyo",
          })}{" "}
          <meter max={data.approved || 1} value={b.n} /> {b.n}通
        </div>
      ))}
    </details>
  ) : null;
}
function App() {
  const [info, set] = useState<ReturnType<typeof event>>(),
    [page, route] = useState(location.hash),
    [layout, choose] = useState<Layout>(initial),
    [left, time] = useState(0),
    [error, fail] = useState(false);
  function sync() {
    api("event")
      .then((v) => {
        set(v);
        fail(false);
      })
      .catch(() => fail(true));
  }
  useEffect(() => {
    sync();
    const hash = () => {
      route(location.hash);
      sync();
      scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) sync();
    });
  }, []);
  useEffect(() => {
    if (!info) return;
    const start = performance.now();
    const tick = () => {
      const now = info.now + performance.now() - start;
      time(Math.max(0, Math.ceil((info.delivery - now) / 1000)));
      if (
        [info.cutoff, info.delivery, info.end].some(
          (t) => info.now < t && now >= t,
        )
      ) {
        clearInterval(id);
        sync();
      }
    };
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [info]);
  if (error && !info)
    return (
      <main>
        通信できません。<button onClick={sync}>再試行</button>
      </main>
    );
  if (!info) return <main>郵便局を開いています…</main>;
  if (info.phase === "CLOSED")
    return (
      <main>
        <h1>2027年の交換は終了しました</h1>お問い合わせ窓口は準備中です。
      </main>
    );
  return (
    <main>
      {error && <button onClick={sync}>状態更新に失敗 ・ 再試行</button>}
      <header>
        <a href="#" className="brand">
          <b>〒</b>
          <span>ひつじ郵便局</span>
        </a>
        <nav>
          {["ARCHIVE", "RESULTS"].includes(info.phase) && (
            <a href="#archive">年賀状展</a>
          )}
          <a href="#edit">つくる</a>
          <a href="#receive">受け取る</a>
          <a href="#rules">参加ルール</a>
        </nav>
      </header>
      {page === "#archive" ? (
        <Gallery />
      ) : page === "#edit" ? (
        <Editor
          confirm={(v) => {
            choose(v);
            location.hash = "confirm";
          }}
        />
      ) : page === "#confirm" ? (
        <Confirm a={layout} open={info.open} />
      ) : page === "#receive" ? (
        <Inbox />
      ) : page === "#rules" ? (
        <Rules />
      ) : (
        <div className="hero">
          <section>
            <div className="eyebrow">二〇二七　／　匿名年賀状交換</div>
            <h1>
              まだ見ぬ誰かに、
              <br />
              春を送ろう<span>。</span>
            </h1>
            <p>
              年賀状を一通、ポストへ。
              <br />
              審査を通った一通ずつを、元旦に交換します。
            </p>
            <a className="primary" href="#edit">
              年賀状をつくる　→
            </a>{" "}
            <a className="link" href="#receive">
              受け取る ↗
            </a>
            <p>
              <small>
                {info.open
                  ? "受付中　12月31日 23時まで"
                  : info.phase === "DELAYED"
                    ? "配達準備中・遅延しています"
                    : "受付終了"}
                （日本時間）
              </small>
            </p>
            <Stats />
          </section>
          <aside>
            <Preview card={template(initial)} controls={false} />
          </aside>
        </div>
      )}
      <footer>
        合成データ専用 ・ 演習時計　｜　
        {left > 0
          ? "元旦まで " +
            Math.floor(left / 86400) +
            "日 " +
            new Date(left * 1000).toISOString().slice(11, 19)
          : "2027年 元旦"}
        　 <a href="/licenses.txt">書体ライセンス</a>
      </footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
