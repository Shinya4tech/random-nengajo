import { assign } from "./deliver.ts";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import type { Env } from "../src/api.ts";
import { apply, publish, decisions, reconcile, snapshot } from "./review.ts";
import { check } from "../src/card.ts";
import {
  end,
  archive,
  cutoff,
  delivery,
  event,
  results,
  type State,
} from "../src/event.ts";
const dates: Record<string, number> = {
  cutoff,
  seal: cutoff + 1200000,
  delivery,
  archive,
  results,
  end,
};
async function save(name: string, rows: unknown[], dir: string) {
  await writeFile(
    dir + "/" + name + ".jsonl",
    rows.map((r) => JSON.stringify(r)).join("\n") + "\n",
    { mode: 0o600 },
  );
  return { rows: rows.length };
}
async function read(name: string, dir: string) {
  return (await readFile(dir + "/" + name + ".jsonl", "utf8"))
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((s) => JSON.parse(s));
}
export async function control(e: Env, args: string[], dir = ".local") {
  const [target, cmd, arg] = args,
    commit = args.at(-1) === "--apply",
    db = e.DB;
  check(target === "local" && e.mode === "synthetic");
  const state = (await db.prepare("SELECT * FROM state").first<State>())!;
  const info = event(state);
  switch (cmd) {
    case "exhibit":
      check(info.phase === "ARCHIVE" || info.phase === "RESULTS");
      return publish(e, commit);
    case "assign":
      return assign(e, commit);
    case "status":
      return {
        info,
        state,
        counts: (
          await db
            .prepare(
              "SELECT status,count(*) n,min(created) oldest FROM cards GROUP BY status",
            )
            .all()
        ).results,
        audit: (
          await db
            .prepare(
              "SELECT at,action,n FROM audit ORDER BY rowid DESC LIMIT 10",
            )
            .all()
        ).results,
      };
    case "export":
      return save("metadata", await snapshot(e), dir);
    case "fixture":
      return save(
        "results",
        await decisions(e, await read("metadata", dir)),
        dir,
      );
    case "import":
      return apply(e, await read("results", dir), commit);
    case "reconcile":
      return reconcile(e, commit);
    case "clock": {
      const to = dates[arg];
      check(Number.isInteger(to) && to >= info.now);
      if (commit)
        await db
          .prepare("UPDATE state SET clock=? WHERE clock<=?")
          .bind(to, to)
          .run();
      return { from: info.now, to, commit };
    }
    case "stop":
    case "pause":
    case "resume": {
      if (commit)
        await db.exec(
          "UPDATE state SET " +
            (cmd === "stop"
              ? "stopped=1"
              : cmd === "pause"
                ? "paused=1"
                : "paused=0"),
        );
      return { cmd, commit };
    }
    case "deletion-plan": {
      let objects = 0,
        cursor: string | undefined;
      do {
        const page = await e.CARDS.list({ cursor });
        objects += page.objects.length;
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
      return {
        scope: "nenga-2027/local",
        cards: state.total,
        objects,
        dryRun: true,
      };
    }
    default:
      throw Error("UNKNOWN");
  }
}
export function adminSocket(e: Env) {
  let busy = false;
  return createServer((socket) => {
    socket.on("error", () => {});
    socket.once("data", async (data) => {
      if (busy) return socket.end("BUSY");
      busy = true;
      try {
        socket.end(
          JSON.stringify(await control(e, JSON.parse(data.toString()))),
        );
      } catch {
        socket.end("REFUSED");
      } finally {
        busy = false;
      }
    });
  }).listen(".local/admin.sock");
}
