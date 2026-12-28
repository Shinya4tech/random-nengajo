import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, template, validate, clean, nick, wrap } from "../src/card.ts";
test("bounds", () => {
  const full = {
    ...initial,
    texts: Array(5).fill("花".repeat(300)),
    writing: [0, 1, 0, 1, 0],
  };
  const c = template(full);
  assert.equal(c.objs.length, 6);
  for (let k = 0; k < 45; k++)
    c.objs.push(["s", 0, 0, 65535, 1, 1, 35999, 16777215]);
  validate(c);
  c.objs.push(c.objs[1]);
  assert.throws(() => validate(c));
  for (const s of ["🌸".repeat(301), "a\u202e", "\u0000", "<b>"])
    assert.throws(() => clean(s));
  assert.equal(nick(" "), "匿名さん");
  assert.equal(nick("花".repeat(20)).length, 20);
  assert.throws(() => nick("花".repeat(21)));
  assert.throws(() =>
    template({
      ...full,
      texts: [...full.texts, "x"],
      writing: [...full.writing, 0],
    }),
  );
  assert.deepEqual(wrap("A。ー\n春", 2), [["A", "。"], ["ー"], ["春"]]);
  for (const x of [-1, 65536, NaN, Infinity, 0.3]) {
    c.objs.pop();
    c.objs.push(["s", 0, x, 1, 1, 1, 0, 0]);
    assert.throws(() => validate(c));
  }
});
test("full landscape and portrait, exact field types", () => {
  for (const id of ["t01-v1", "t02-v1"]) {
    for (const orientation of [0, 1]) {
      const full = {
        template: id,
        texts: Array(5).fill("賀".repeat(300)),
        writing: Array(5).fill(orientation),
      };
      validate(template(full));
      assert.throws(() =>
        template({
          ...full,
          texts: [...full.texts.slice(1), "花".repeat(301)],
        }),
      );
    }
  }
  const c = template(initial);
  assert.throws(() => validate({ ...c, objs: [...c.objs, ...c.objs] }));
  assert.throws(() =>
    validate({ ...c, objs: [["i", "local", 0, 0, 1, 1, 0]] }),
  );
  assert.throws(() => validate({ ...c, bg: 16777216 }));
});
