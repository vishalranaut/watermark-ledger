import { solve } from "./src/index.ts";
import { platform, arch, cpus } from "node:os";

const input = {
  width: 100,
  delay: 5,
  partitions: ["a", "b"],
  events: Array.from({ length: 2000 }, (_, i) => ({
    partition: i % 2 ? "a" : "b",
    offset: i >> 1,
    time: i,
    value: 1,
  })),
};
for (let i = 0; i < 8; i++) solve(input);
const samples = [];
for (let i = 0; i < 75; i++) {
  const start = performance.now();
  solve(input);
  samples.push(performance.now() - start);
}
samples.sort((a, b) => a - b);
const quantile = (q) =>
  Number(samples[Math.ceil(samples.length * q) - 1].toFixed(5));
console.log(
  JSON.stringify(
    {
      workload: "2000 events across two partitions",
      node: process.version,
      os: platform(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      iterations: samples.length,
      warmup: 8,
      medianMs: quantile(0.5),
      p95Ms: quantile(0.95),
    },
    null,
    2,
  ),
);
