import { connect } from "node:net";
const args = process.argv.slice(2);
if (args[0] !== "local") throw Error("local only");
const client = connect(".local/admin.sock", () =>
  client.write(JSON.stringify(args)),
);
let result = "";
client.on("data", (v) => (result += v));
client.on("end", () => {
  try {
    console.log(JSON.stringify(JSON.parse(result), null, 2));
  } catch {
    console.error("操作できません。状態と入力を確認してください。");
    process.exitCode = 1;
  }
});
client.on("error", () => {
  console.error("先にローカルサーバーを起動してください。");
  process.exitCode = 1;
});
