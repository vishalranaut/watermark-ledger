import { test } from "node:test";
import assert from "node:assert/strict";
import { solve } from "../src/index.ts";
import example from "../example.json" with { type: "json" };

test("global watermark closes half-open bins and accounts for replays", () => {
  const r = solve(example);
  assert.equal(r.watermark, 10);
  assert.equal(r.duplicate, 1);
  assert.equal(r.late, 1);
  assert.deepEqual(r.emitted, [{ start: 0, count: 2, sum: 5 }]);
  assert.deepEqual(r.checkpoint.open, [{ start: 10, count: 2, sum: 10 }]);
});
test("idle input prevents premature finalization", () => {
  const r = solve({
    ...example,
    events: example.events.filter((e) => e.partition === "a"),
  });
  assert.equal(r.watermark, -1);
  assert.equal(r.late, 0);
  assert.deepEqual(r.emitted, []);
});
test("offset gaps, overflow, corrupt state and incompatible recovery fail", () => {
  const { checkpoint } = solve(example);
  assert.throws(
    () => solve({ ...example, events: [example.events[2]] }),
    /gap/,
  );
  assert.throws(() => solve({ ...example, width: 2, checkpoint }));
  assert.throws(() =>
    solve({
      ...example,
      checkpoint: { ...checkpoint, open: [{ start: 0, count: 1, sum: 2 }] },
    }),
  );
  assert.throws(() =>
    solve({
      ...example,
      events: [{ ...example.events[0], time: Number.MAX_SAFE_INTEGER }],
    }),
  );
});
test("100 independently generated traces preserve the result across restart and redelivery", () => {
  let seed = 71;
  const rand = (n) => (seed = (seed * 16807) % 2147483647) % n;
  for (let i = 0; i < 100; i++) {
    const offsets = { a: 0, b: 0 };
    const events = Array.from({ length: 60 }, () => {
      const partition = rand(2) ? "a" : "b";
      const offset = offsets[partition]++;
      return {
        partition,
        offset,
        time: offset * 4 + rand(24),
        value: rand(12) - 5,
      };
    });
    const mid = 1 + rand(59);
    const all = solve({ ...example, events });
    const first = solve({ ...example, events: events.slice(0, mid) });
    const checkpoint = JSON.parse(JSON.stringify(first.checkpoint));
    const tail = solve({
      ...example,
      events: events.slice(mid - 1),
      checkpoint,
    });
    assert.deepEqual(checkpoint, first.checkpoint);
    assert.deepEqual([...first.emitted, ...tail.emitted], all.emitted);
    assert.deepEqual(all.checkpoint, tail.checkpoint);
    assert.equal(first.late + tail.late, all.late);
    assert.equal(tail.duplicate, 1);
    const total = [...all.emitted, ...all.checkpoint.open].reduce(
      (s, b) => s + b.count,
      0,
    );
    assert.equal(total + all.late, events.length);
  }
});
