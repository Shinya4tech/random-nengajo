import { check, dims, wrap, validate, type Card, type Layer } from "./card.ts";
type C = CanvasRenderingContext2D;
export const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
export const index = (l: Layer) => (l[0] === "t" ? 1 : 2);
export function box(l: Layer, c: Card) {
  const i = index(l),
    [w, h] = dims(c);
  return l.slice(i, i + 4).map((v, k) => (Number(v) * (k % 2 ? h : w)) / 65535);
}
function fuji(g: C, w: number, h: number) {
  g.scale(Math.min(w / 940, h / 700), Math.min(w / 940, h / 700));
  const ink = "#193e43",
    paper = "#fffaed",
    gold = "#c5984e";
  function circle(x: number, y: number, r: number, c: string) {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  function path(d: string, c: string) {
    g.fillStyle = c;
    g.fill(new Path2D(d));
  }
  circle(105, -123, 187, "#d64b35");
  for (const [x, y] of [
    [-300, -135],
    [250, -30],
    [-370, 35],
  ]) {
    g.fillStyle = gold;
    for (let i = 0; i < 3; i++)
      g.fillRect(x - i * 40, y + i * 18, 170 + i * 20, 6);
  }
  path("M-460 190 Q-210 90 -101 -157 L-10 -157 Q96 60 453 190Z", ink);
  path(
    "M-181 -18 L-101 -157 H-10 L77 -26 L8 -69 L-7 -23 L-49 -83 L-96 -12 L-107 -73Z",
    paper,
  );
  for (let j = 0; j < 3; j++)
    for (let i = -3; i <= 3; i++) {
      const x = i * 142 + (j % 2) * 71,
        y = 215 + j * 38;
      for (let k = 0; k < 5; k++)
        circle(x, y, 71 - k * 9, k % 2 ? paper : "#488585");
    }
  g.fillStyle = paper;
  g.fillRect(-500, 300, 1000, 100);
  g.translate(64, 90);
  for (const x of [-70, 70]) {
    g.fillStyle = ink;
    g.fillRect(x - 10, 85, 22, 67);
  }
  for (const r of [67, 59]) {
    const col = r === 67 ? ink : paper;
    circle(0, 0, 105, col);
    for (let i = 0; i < 10; i++)
      circle(Math.cos(i * 0.628) * 88, Math.sin(i * 0.628) * 79, r, col);
  }
  for (const x of [-72, 72]) {
    circle(x, -12, 44, gold);
    circle(x, -12, 27, ink);
    circle(x, -12, 17, gold);
  }
  circle(0, 12, 69, ink);
  for (const x of [-26, 26]) circle(x, 8, 7, paper);
  path("M-11 27 H11 L0 40Z", paper);
  g.fillStyle = "#cc4029";
  g.fillRect(-63, 82, 126, 22);
  circle(0, 111, 15, gold);
}
const font = (n: number, size: number) =>
  size + 'px "Noto ' + (n ? "Sans" : "Serif") + ' JP"';
export async function draw(
  canvas: HTMLCanvasElement,
  c: Card,
  photo?: Blob,
  promo = false,
) {
  validate(c, true);
  const [W, H] = dims(c);
  await Promise.all(
    c.objs.map((l) =>
      l[0] === "t" ? document.fonts.load(font(l[8], l[5] / 10), l[11]) : null,
    ),
  );
  const image = photo ? await createImageBitmap(photo) : null;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d")!;
  g.fillStyle = hex(c.bg);
  g.fillRect(0, 0, W, H);
  for (const l of c.objs) {
    const [x, y, w, h] = box(l, c);
    g.save();
    g.translate(x, y);
    g.rotate((l[6] * Math.PI) / 18000);
    g.beginPath();
    g.rect(-w / 2, -h / 2, w, h);
    g.clip();
    if (l[0] === "i") {
      if (l[1] === "fuji-v1") fuji(g, w, h);
      else {
        check(image);
        g.drawImage(image, -w / 2, -h / 2, w, h);
      }
    } else {
      g.fillStyle = hex(l[7]);
      if (l[0] === "s") {
        if (l[1] === 1) {
          g.beginPath();
          g.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
          g.fill();
        } else g.fillRect(-w / 2, l[1] ? -3 : -h / 2, w, l[1] ? 6 : h);
      } else {
        const size = l[5] / 10,
          v = l[10],
          span = v ? h : w;
        g.font = font(l[8], size);
        g.textBaseline = "middle";
        g.textAlign = "center";
        const lines = wrap(l[11], Math.max(1, Math.floor(span / size)));
        lines.forEach((line, j) =>
          line.forEach((ch, k) => {
            const a =
                -span / 2 +
                ((span - line.length * size) * l[9]) / 2 +
                (k + 0.5) * size,
              b = (j - (lines.length - 1) / 2) * size * 1.18;
            g.save();
            g.translate(v ? -b : a, v ? a : b);
            if (v && /[、。]/.test(ch)) g.translate(size * 0.54, -size * 0.52);
            if (v && /[ーA-Za-z0-9（）「」]/.test(ch)) g.rotate(Math.PI / 2);
            g.fillText(ch, 0, 0, size);
            g.restore();
          }),
        );
      }
    }
    g.restore();
  }
  image?.close();
  if (promo) {
    g.fillStyle = "white";
    g.fillRect(0, H - 42, W, 42);
    g.fillStyle = "#222";
    g.font = "24px sans-serif";
    g.fillText(location.origin, 20, H - 12);
  }
}
export function blob(c: HTMLCanvasElement, type = "image/png", q = 1) {
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject()), type, q),
  );
}
export async function compress(file: File) {
  check(
    file.size <= 8000000 &&
      ["image/png", "image/jpeg", "image/webp"].includes(file.type),
  );
  const a = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  check(
    (a[0] === 137 && a[1] === 80) ||
      (a[0] === 255 && a[1] === 216) ||
      String.fromCharCode(...a.slice(8)) === "WEBP",
  );
  const image = await createImageBitmap(file);
  try {
    check(image.width * image.height <= 20000000);
    const canvas = document.createElement("canvas"),
      g = canvas.getContext("2d")!;
    for (
      let r = Math.min(1, 1200 / Math.max(image.width, image.height));
      r > 0.02;
      r *= 0.75
    ) {
      canvas.width = Math.max(1, Math.round(image.width * r));
      canvas.height = Math.max(1, Math.round(image.height * r));
      g.fillStyle = "white";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(image, 0, 0, canvas.width, canvas.height);
      const b = await blob(canvas, "image/jpeg", 0.84);
      if (b.size <= 204800) return b;
    }
    throw Error();
  } finally {
    image.close();
  }
}
