import { useEffect, useRef, useState } from "react";
import {
  initial,
  validate,
  template,
  clean,
  count,
  check,
  type Card,
  type Layout,
  type Layer,
} from "./card.ts";
import { box, index, draw, compress, hex, blob } from "./render.ts";
type Draft = { layout: Layout; free: Card; photo?: Blob };
async function store(d?: Draft) {
  const db = await new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open("nenga", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("draft");
    r.onsuccess = () => ok(r.result);
    r.onerror = fail;
  });
  return new Promise<Draft | undefined>((ok, fail) => {
    const tx = db.transaction("draft", d ? "readwrite" : "readonly"),
      s = tx.objectStore("draft");
    const r = d ? s.put(d, 1) : s.get(1);
    tx.oncomplete = () => ok(d ? undefined : (r.result as Draft));
    tx.onabort = fail;
    db.close();
  });
}
export function Preview({
  card,
  photo,
  own = false,
  controls = true,
  move,
}: {
  card: Card;
  photo?: Blob;
  own?: boolean;
  controls?: boolean;
  move?: (i: number, x: number, y: number, start: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    drag = useRef<number[]>([]);
  const [zoom, scale] = useState(1),
    [promo, set] = useState(false),
    [error, err] = useState(false);
  useEffect(() => {
    let alive = true;
    const temp = document.createElement("canvas");
    draw(temp, card, photo)
      .then(() => {
        if (!alive) return;
        const c = ref.current!;
        c.width = temp.width;
        c.height = temp.height;
        c.getContext("2d")!.drawImage(temp, 0, 0);
        err(false);
      })
      .catch(() => {
        if (alive) err(true);
      });
    return () => {
      alive = false;
    };
  }, [card, photo]);
  async function save() {
    try {
      const c = document.createElement("canvas");
      await draw(c, card, photo, promo);
      const a = document.createElement("a");
      a.download = "nenga-2027.png";
      a.href = URL.createObjectURL(await blob(c));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      err(true);
    }
  }
  return (
    <div className="preview">
      <div className={zoom > 1 ? "zoom" : "sheet"}>
        <canvas
          aria-label="年賀状プレビュー"
          className={move ? "drag" : ""}
          ref={ref}
          onPointerDown={(e) => {
            if (!move) return;
            const c = e.currentTarget,
              r = c.getBoundingClientRect();
            const i = card.objs.findLastIndex((l) => {
              const [x, y, w, h] = box(l, card),
                a = (l[6] * Math.PI) / 18000,
                dx = (e.nativeEvent.offsetX * c.width) / r.width - x,
                dy = (e.nativeEvent.offsetY * c.height) / r.height - y;
              return (
                Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= w / 2 &&
                Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= h / 2
              );
            });
            if (i < 0) return;
            const l = card.objs[i],
              j = index(l);
            drag.current = [
              i,
              e.clientX,
              e.clientY,
              Number(l[j]),
              Number(l[j + 1]),
            ];
            c.setPointerCapture(e.pointerId);
            move(i, 0, 0, true);
          }}
          onPointerMove={(e) => {
            if (
              !move ||
              !e.currentTarget.hasPointerCapture(e.pointerId) ||
              !drag.current.length
            )
              return;
            const [i, x, y, a, b] = drag.current,
              r = e.currentTarget.getBoundingClientRect();
            move(
              i,
              a + ((e.clientX - x) * 65535) / r.width,
              b + ((e.clientY - y) * 65535) / r.height,
              false,
            );
          }}
          onLostPointerCapture={() => (drag.current = [])}
        />
      </div>
      {move && (
        <button onClick={() => scale(zoom === 1 ? 2 : 1)}>
          {zoom === 1 ? "拡大" : "全体表示"}
        </button>
      )}
      {error && (
        <p role="alert">描画できません。画像と書体をご確認ください。</p>
      )}
      {controls && (
        <>
          <button onClick={save}>PNGを保存</button>
          {own && (
            <label>
              <input
                type="checkbox"
                checked={promo}
                onChange={(e) => set(e.target.checked)}
              />{" "}
              サイトURLを付ける
            </label>
          )}
        </>
      )}
    </div>
  );
}
const blank: Card = { v: 1, o: 0, bg: 0xfffaed, objs: [] };
const bound = (n: number) => Math.min(65535, Math.max(0, Math.round(n)));
export function Editor({ confirm }: { confirm: (a: Layout) => void }) {
  const [uploading, loading] = useState(false);
  const [d, set] = useState<Draft>({ layout: initial, free: blank }),
    [free, mode] = useState(false),
    [i, select] = useState(0),
    [error, msg] = useState(""),
    [saved, status] = useState("読込中"),
    [ready, enable] = useState(false);
  const undo = useRef<Draft[]>([]),
    redo = useRef<Draft[]>([]);
  useEffect(() => {
    store()
      .then((v) => {
        if (v) {
          template(v.layout);
          validate(v.free, true);
          check(
            v.free.objs.every(
              (l) =>
                l[0] !== "i" || (l[1] === "local" && v.photo instanceof Blob),
            ),
          );
          set(v);
        }
        enable(true);
      })
      .catch(() => status("復元失敗・自動保存停止"));
  }, []);
  useEffect(() => {
    if (!ready) return;
    status("保存中");
    const id = setTimeout(
      () =>
        store(d)
          .then(() => status("端末に保存済み"))
          .catch(() => status("保存失敗・空き容量を確認")),
      250,
    );
    return () => clearTimeout(id);
  }, [ready, d]);
  const a = d.layout,
    c = d.free,
    ls = c.objs,
    l = ls[i],
    j = l ? index(l) : 0;
  function update(next: Draft, record = true) {
    try {
      template(next.layout);
      validate(next.free, true);
      if (record) {
        undo.current.push(d);
        if (undo.current.length > 40) undo.current.shift();
        redo.current = [];
      }
      set(next);
      msg("");
    } catch {
      msg("文字数・改行・使用文字・枠の上限を確認してください。");
    }
  }
  function layout(ch: Partial<Layout>) {
    update({ ...d, layout: { ...a, ...ch } });
  }
  function change(ch: Partial<Card>, photo = d.photo, record = true) {
    update({ ...d, free: { ...c, ...ch }, photo }, record);
  }
  function edit(k: number, v: string | number) {
    const objs = structuredClone(ls);
    objs[i][k] = v;
    change({ objs });
  }
  function add(obj: Layer, photo?: Blob) {
    try {
      validate({ ...c, objs: [...ls, obj] }, true);
      select(ls.length);
      change({ objs: [...ls, obj] }, photo);
    } catch {
      msg("追加できる上限です。");
    }
  }
  function history(back: boolean) {
    const v = (back ? undo : redo).current.pop();
    if (v) {
      (back ? redo : undo).current.push(d);
      set(v);
      select(0);
      msg("");
    }
  }
  function shift(delta: number) {
    const objs = ls.slice(),
      to = Math.max(0, Math.min(ls.length - 1, i + delta));
    objs.splice(to, 0, ...objs.splice(i, 1));
    change({ objs });
    select(to);
  }
  const field = (s: string, fn: (s: string) => void) => (
    <label>
      本文　{count(s)} / 300
      <textarea
        value={s}
        onChange={(e) => {
          try {
            fn(clean(e.target.value));
          } catch {
            msg("300字以内で、URL・制御文字・山括弧を除いてください。");
          }
        }}
      />
    </label>
  );
  if (saved === "読込中") return <p>下書きを確認中…</p>;
  return (
    <>
      <div className="bar">
        <button aria-pressed={!free} onClick={() => mode(false)}>
          交換用
        </button>
        <button aria-pressed={free} onClick={() => mode(true)}>
          自由制作
        </button>
        <small>{saved}</small>
      </div>
      <div className="editor">
        <Preview
          card={free ? c : template(a)}
          photo={free ? d.photo : undefined}
          own
          move={
            !free || uploading
              ? undefined
              : (n, x, y, start) => {
                  if (start) {
                    select(n);
                    undo.current.push(d);
                    if (undo.current.length > 40) undo.current.shift();
                    redo.current = [];
                    return;
                  }
                  const objs = structuredClone(ls),
                    obj = objs[n],
                    k = index(obj);
                  obj[k] = bound(x);
                  obj[k + 1] = bound(y);
                  change({ objs }, d.photo, false);
                }
          }
        />
        <fieldset
          disabled={uploading}
          onKeyDown={(e) => {
            if (!free || !l || !(e.target instanceof HTMLButtonElement)) return;
            const k = [
              "ArrowLeft",
              "ArrowUp",
              "ArrowRight",
              "ArrowDown",
            ].indexOf(e.key);
            if (k >= 0) {
              e.preventDefault();
              edit(
                j + (k % 2),
                bound(Number(l[j + (k % 2)]) + (k < 2 ? -256 : 256)),
              );
            }
          }}
        >
          <div className="bar">
            <button onClick={() => history(true)}>戻す</button>
            <button onClick={() => history(false)}>やり直す</button>
          </div>
          {error && <p role="alert">{error}</p>}
          {free ? (
            <>
              <h2>自由制作 ・ 端末内限定</h2>
              <div className="bar">
                <button onClick={() => change({ o: 1 - c.o })}>縦横切替</button>
                <label>
                  背景{" "}
                  <input
                    type="color"
                    value={hex(c.bg)}
                    onChange={(e) =>
                      change({ bg: parseInt(e.target.value.slice(1), 16) })
                    }
                  />
                </label>
              </div>
              <div className="bar">
                <button
                  onClick={() =>
                    add([
                      "t",
                      32768,
                      6500 + ls.filter((v) => v[0] === "t").length * 9000,
                      55000,
                      8600,
                      600,
                      0,
                      0x193e43,
                      0,
                      1,
                      0,
                      "新春",
                    ])
                  }
                >
                  ＋文章
                </button>
                {["四角", "楕円", "線"].map((s, k) => (
                  <button
                    key={k}
                    onClick={() =>
                      add(["s", k, 32768, 32768, 14000, 9000, 0, 0xd44231])
                    }
                  >
                    {s}
                  </button>
                ))}
              </div>
              <label>
                画像１枚（8MB・2000万画素まで）
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!!d.photo}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file)
                      try {
                        loading(true);
                        const photo = await compress(file),
                          bitmap = await createImageBitmap(photo);
                        const ratio =
                          (bitmap.width / bitmap.height) *
                          (c.o ? 1000 / 1480 : 1480 / 1000);
                        bitmap.close();
                        add(
                          [
                            "i",
                            "local",
                            32768,
                            49500,
                            Math.max(1, Math.round(32000 * Math.min(1, ratio))),
                            Math.max(
                              1,
                              Math.round(32000 * Math.min(1, 1 / ratio)),
                            ),
                            0,
                          ],
                          photo,
                        );
                      } catch {
                        msg("画像の形式かサイズを確認してください。");
                      } finally {
                        loading(false);
                      }
                  }}
                />
              </label>
              <div className="bar">
                {ls.map((o, n) => (
                  <button
                    key={n}
                    aria-pressed={i === n}
                    onClick={() => select(n)}
                  >
                    {n + 1}
                    {{ t: "文", s: "形", i: "絵" }[o[0]]}
                  </button>
                ))}
              </div>
              {l && (
                <>
                  <div className="bar">
                    <button onClick={() => shift(-1)}>背面へ</button>
                    <button onClick={() => shift(1)}>前面へ</button>
                    <button disabled={l[0] === "i"} onClick={() => add([...l])}>
                      複製
                    </button>
                    <button
                      onClick={() => {
                        update({
                          ...d,
                          photo: l[0] === "i" ? undefined : d.photo,
                          free: { ...c, objs: ls.filter((_, n) => n !== i) },
                        });
                        select(0);
                      }}
                    >
                      削除
                    </button>
                  </div>
                  {l[0] === "t" && (
                    <>
                      {field(l[11], (s) => edit(11, s))}
                      {[
                        ["明朝", "ゴシック"],
                        ["先頭", "中央", "末尾"],
                        ["横書き", "縦書き"],
                      ].map((opts, k) => (
                        <select
                          aria-label={["書体", "配置", "方向"][k]}
                          key={k}
                          value={l[k + 8]}
                          onChange={(e) => edit(k + 8, +e.target.value)}
                        >
                          {opts.map((s, m) => (
                            <option key={s} value={m}>
                              {s}
                            </option>
                          ))}
                        </select>
                      ))}
                    </>
                  )}
                  {l[0] !== "i" && (
                    <label>
                      色{" "}
                      <input
                        type="color"
                        value={hex(l[7])}
                        onChange={(e) =>
                          edit(7, parseInt(e.target.value.slice(1), 16))
                        }
                      />
                    </label>
                  )}
                  {[
                    "左右",
                    "上下",
                    "幅",
                    "高さ",
                    ...(l[0] === "t" ? ["文字サイズ"] : []),
                    "回転",
                  ].map((s, k) => (
                    <label key={s}>
                      {s}{" "}
                      <input
                        type="range"
                        min={
                          k + j === 5 && l[0] === "t"
                            ? 100
                            : k >= 2 && k < 4
                              ? 1
                              : 0
                        }
                        max={k + j === 6 ? 35999 : k === 4 ? 3000 : 65535}
                        value={l[j + k]}
                        onChange={(e) => edit(j + k, +e.target.value)}
                      />
                    </label>
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <h2>絵柄とことば</h2>
              <div className="bar">
                {["初日の出・縦", "初日の出・横"].map((s, k) => (
                  <button
                    key={s}
                    aria-pressed={a.template === "t0" + (k + 1) + "-v1"}
                    onClick={() => layout({ template: "t0" + (k + 1) + "-v1" })}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {a.texts.map((s, k) => (
                <div key={k}>
                  {field(s, (v) => layout({ texts: a.texts.with(k, v) }))}
                  <button
                    onClick={() =>
                      layout({ writing: a.writing.with(k, 1 - a.writing[k]) })
                    }
                  >
                    {a.writing[k] ? "横書きに" : "縦書きに"}
                  </button>
                  {a.texts.length > 1 && (
                    <button
                      onClick={() =>
                        layout({
                          texts: a.texts.toSpliced(k, 1),
                          writing: a.writing.toSpliced(k, 1),
                        })
                      }
                    >
                      枠を削除
                    </button>
                  )}
                </div>
              ))}
              <button
                disabled={a.texts.length >= 5}
                onClick={() =>
                  layout({
                    texts: [...a.texts, ""],
                    writing: [...a.writing, 0],
                  })
                }
              >
                ＋文章枠
              </button>
              <button
                className="primary"
                disabled={saved === "保存中"}
                onClick={() => confirm(a)}
              >
                投稿内容を確認 →
              </button>
            </>
          )}
          <p>
            個人情報は書かず、保存前に文字の切れをご確認ください。下書きは投稿されません。
          </p>
        </fieldset>
      </div>
    </>
  );
}
