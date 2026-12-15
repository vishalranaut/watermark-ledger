import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { solve } from "../src/index.ts";
import example from "../example.json" with { type: "json" };

const cli = (args, input) =>
  spawnSync(process.execPath, ["src/cli.mjs", ...args], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
    input,
  });
test("file and stdin produce the same JSON as the library", () => {
  for (const result of [
    cli(["example.json"]),
    cli(["-"], JSON.stringify(example)),
  ]) {
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), solve(example));
  }
});
test("malformed or invalid input produces an error without partial JSON", () => {
  for (const bad of ["{", "{}", "null"]) {
    const result = cli([], bad);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.ok(result.stderr.trim());
  }
});
