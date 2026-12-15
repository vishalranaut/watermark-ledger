# watermark-ledger

A fast producer can close a window before a slow producer catches up. Coordinate event time across partitions and retain a restartable checkpoint after each batch.

## Try the example

Use Node.js 24.12 or newer. There are no runtime dependencies. Run these commands from this directory.

```sh
node src/cli.mjs example.json
node --test
node bench.mjs
```

The command also accepts JSON on stdin using `node src/cli.mjs -`. Invalid input produces a diagnostic on stderr and exit code 1.

## Development checks

Run `npm ci --ignore-scripts` and then `npm run check` to verify source formatting, strict TypeScript and all tests. Development tool versions are locked in package-lock.json.

## Input

Provide a positive integer width, nonnegative delay, distinct partition names and events carrying partition, offset, time and signed integer value. Times and offsets start at zero or above. Each partition begins at offset zero and increments by one. To resume, send the returned checkpoint with unchanged configuration and the next batch.

[Sample input](example.json) · [Typed API](src/index.ts)

```ts
import { solve } from "./src/index.ts"
import sample from "./example.json" with { type: "json" }
console.log(solve(sample))
```

## Reading the result

The sample closes [0,10) with two values summing to 5. One redelivery and one late event are counted separately. The checkpoint holds the second window open. No implicit flush occurs at end of input.

```json
{
  "watermark": 10,
  "duplicate": 1,
  "late": 1,
  "emitted": [
    {
      "start": 0,
      "count": 2,
      "sum": 5
    }
  ],
  "checkpoint": {
    "width": 10,
    "delay": 2,
    "cursors": {
      "a": {
        "offset": 2,
        "latest": 15
      },
      "b": {
        "offset": 1,
        "latest": 12
      }
    },
    "open": [
      {
        "start": 10,
        "count": 2,
        "sum": 10
      }
    ]
  }
}
```

## Design

Use the smallest partition maximum minus delay as a watermark with a floor of -1. Close a half-open window when its end reaches the watermark. Ignore replayed offsets and reject gaps. Copy checkpoint state before applying events, so failed batches do not mutate the caller’s state.

[Architecture](docs/architecture.md) · [Decision record](docs/adr/001-engine.md)

## Test and benchmark

100 generated histories compare uninterrupted execution with checkpoint recovery and one redelivery. Counts must be conserved across closed, open and late records. See [tests](test/core.test.mjs). The benchmark times 2000 events across two partitions after eight warm-up calls. The [local run](validation.json) records the machine, runtime, iteration count, median and p95. Parsing and file I/O are excluded. This is one local measurement.

## Limits and next step

A silent partition can stall the watermark and accumulate unbounded state. With E events, P partitions and W open windows, scans cost up to O(E × (P + W)) plus output sorting. Use trusted checkpoints and immutable offsets. A durable consumer must commit output and checkpoint together to avoid duplicate side effects.

Next step — Add window corrections.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Apache 2.0](LICENSE)
