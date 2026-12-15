type Event = { partition: string; offset: number; time: number; value: number };
type Bin = { start: number; count: number; sum: number };
type Cursor = { offset: number; latest: number };
type State = {
  width: number;
  delay: number;
  cursors: Record<string, Cursor>;
  open: Bin[];
};
export type Input = {
  width: number;
  delay: number;
  partitions: string[];
  events: Event[];
  checkpoint?: State;
};

function nat(n: number) {
  return Number.isSafeInteger(n) && n >= 0;
}

export function solve({ width, delay, partitions, events, checkpoint }: Input) {
  if (
    !nat(width) ||
    !width ||
    !nat(delay) ||
    !Array.isArray(partitions) ||
    !partitions.length ||
    partitions.length > 4096 ||
    partitions.some((p) => typeof p !== "string" || !p.trim()) ||
    new Set(partitions).size !== partitions.length ||
    !Array.isArray(events)
  )
    throw Error("Invalid stream configuration");
  if (
    checkpoint &&
    (checkpoint.width !== width ||
      checkpoint.delay !== delay ||
      Object.keys(checkpoint.cursors).length !== partitions.length ||
      !Array.isArray(checkpoint.open))
  )
    throw Error("Incompatible checkpoint");

  const cursors = new Map<string, Cursor>();
  for (const p of partitions) {
    if (checkpoint && !Object.hasOwn(checkpoint.cursors, p))
      throw Error("Missing partition");
    const c = checkpoint ? checkpoint.cursors[p] : { offset: -1, latest: -1 };
    if (
      !(c.offset === -1 && c.latest === -1) &&
      !(nat(c.offset) && nat(c.latest))
    )
      throw Error("Invalid cursor");
    cursors.set(p, { ...c });
  }
  // Keep the global frontier pinned until every input has made progress.
  function frontier() {
    let min = Infinity;
    for (const c of cursors.values()) min = Math.min(min, c.latest);
    return Math.max(-1, min - delay);
  }
  let watermark = frontier();
  const open = new Map<number, Bin>();
  for (const b of checkpoint?.open ?? []) {
    if (
      !nat(b.start) ||
      b.start % width ||
      !nat(b.start + width) ||
      b.start + width <= watermark ||
      !nat(b.count) ||
      b.count === 0 ||
      !Number.isSafeInteger(b.sum) ||
      open.has(b.start)
    )
      throw Error("Invalid checkpoint window");
    open.set(b.start, { ...b });
  }

  const emitted: Bin[] = [];
  let duplicate = 0;
  let late = 0;
  for (const { partition, offset, time, value } of events) {
    const c = cursors.get(partition);
    if (!c || !nat(offset) || !nat(time) || !Number.isSafeInteger(value))
      throw Error("Invalid event");
    if (offset <= c.offset) {
      duplicate++;
      continue;
    }
    if (offset !== c.offset + 1) throw Error("Offset gap on " + partition);
    const start = time - (time % width);
    if (!nat(start + width)) throw Error("Window overflow");
    if (start + width <= watermark) late++;
    else {
      const bin = open.get(start) ?? { start, count: 0, sum: 0 };
      bin.count++;
      bin.sum += value;
      if (!nat(bin.count) || !Number.isSafeInteger(bin.sum))
        throw Error("Aggregate overflow");
      open.set(start, bin);
    }
    c.offset = offset;
    c.latest = Math.max(c.latest, time);
    const next = frontier();
    if (next === watermark) continue;
    watermark = next;
    for (const [start, b] of open) {
      if (start + width <= watermark) {
        emitted.push(b);
        open.delete(start);
      }
    }
  }
  const sorted = (a: Bin, b: Bin) => a.start - b.start;
  return {
    watermark,
    duplicate,
    late,
    emitted: emitted.sort(sorted),
    checkpoint: {
      width,
      delay,
      cursors: Object.fromEntries(cursors),
      open: [...open.values()].sort(sorted),
    },
  };
}
