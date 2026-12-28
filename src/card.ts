export type TextBox = [
  "t",
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
];
export type Shape = [
  "s",
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export type ImageBox = [
  "i",
  "fuji-v1" | "local",
  number,
  number,
  number,
  number,
  number,
];
export type Layer = TextBox | Shape | ImageBox;
export type Card = { v: 1; o: number; bg: number; objs: Layer[] };
export type Layout = { template: string; texts: string[]; writing: number[] };
export function check(ok: unknown): asserts ok {
  if (!ok) throw Error("INVALID");
}
export function exact(obj: unknown, keys: string) {
  check(
    obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      Object.keys(obj).sort().join(" ") === keys.split(" ").sort().join(" "),
  );
}
export const count = (s: string) => [...s.normalize()].length;
export function clean(s: string, n = 300) {
  check(
    typeof s === "string" &&
      count(s) <= n &&
      !/[\p{Cc}\p{Cf}\p{Cs}<>]|https?:|www\./iu.test(s.replaceAll("\n", "")),
  );
  return s.normalize();
}
export function nick(s: string) {
  const name = clean(s, 20).trim() || "匿名さん";
  check(/^[\p{L}\p{N}ー々 　]+$/u.test(name) && !s.includes("\n"));
  return name;
}
export function int(n: unknown, max = 65535, min = 0) {
  check(Number.isInteger(n) && Number(n) >= min && Number(n) <= max);
}
export function validate(c: Card, local = false) {
  exact(c, "v o bg objs");
  check(c.v === 1 && Array.isArray(c.objs) && c.objs.length <= 51);
  int(c.o, 1);
  int(c.bg, 16777215);
  let t = 0,
    i = 0;
  for (const l of c.objs) {
    check(Array.isArray(l));
    const j = l[0] === "t" ? 1 : 2;
    int(l[j]);
    int(l[j + 1]);
    int(l[j + 2], 65535, 1);
    int(l[j + 3], 65535, 1);
    int(l[6], 35999);
    if (l[0] === "i") {
      check(
        l.length === 7 &&
          ++i <= 1 &&
          (l[1] === "fuji-v1" || (local && l[1] === "local")),
      );
      continue;
    }
    int(l[7], 16777215);
    if (l[0] === "t") {
      check(l.length === 12 && ++t <= 5);
      int(l[5], 3000, 100);
      int(l[8], 1);
      int(l[9], 2);
      int(l[10], 1);
      check(clean(l[11]) === l[11]);
    } else {
      check(l[0] === "s" && l.length === 8);
      int(l[1], 2);
    }
  }
  check(c.objs.length - i <= 50);
  return c;
}
export const initial: Layout = {
  template: "t01-v1",
  texts: ["謹賀新年", "今年もよろしくお願いします"],
  writing: [0, 0],
};
export const dims = (c: Card) => (c.o ? [1480, 1000] : [1000, 1480]);
export function wrap(str: string, n: number) {
  return str.split("\n").flatMap((line) => {
    const chars = [...line];
    return Array.from(
      { length: Math.max(1, Math.ceil(chars.length / n)) },
      (_, i) => chars.slice(i * n, i * n + n),
    );
  });
}
export function fit(l: TextBox, w: number, h: number) {
  for (let size = l[5] / 10; size >= 10; size--) {
    const n = Math.floor((l[10] ? h : w) / size);
    if (n && wrap(l[11], n).length * size * 1.18 <= (l[10] ? w : h))
      return size;
  }
  throw Error("OVERFLOW");
}
export function template({ template, texts, writing }: Layout): Card {
  check(
    ["t01-v1", "t02-v1"].includes(template) &&
      Array.isArray(texts) &&
      texts.length >= 1 &&
      texts.length <= 5 &&
      Array.isArray(writing) &&
      writing.length === texts.length,
  );
  const o = Number(template === "t02-v1");
  const c: Card = {
    v: 1,
    o,
    bg: 0xfffaed,
    objs: [
      [
        "i",
        "fuji-v1",
        o ? 17000 : 32768,
        o ? 32768 : 48500,
        o ? 31500 : 63000,
        o ? 55000 : 32000,
        0,
      ],
    ],
  };
  const [W, H] = dims(c);
  const h = Math.floor((o ? 59000 : 29500) / texts.length);
  texts.forEach((s, k) => {
    const l: TextBox = [
      "t",
      o ? 48700 : 32768,
      Math.round(3000 + (k + 0.5) * h),
      o ? 28800 : 57000,
      h,
      k ? 520 : 1380,
      0,
      k ? 0x193e3b : 0xb53727,
      k ? 1 : 0,
      1,
      writing[k],
      clean(s),
    ];
    int(l[10], 1);
    l[5] = Math.floor(10 * fit(l, (l[3] * W) / 65535, (l[4] * H) / 65535));
    c.objs.push(l);
  });
  return validate(c);
}
