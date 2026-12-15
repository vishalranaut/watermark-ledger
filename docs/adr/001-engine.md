# Decision 1 · tumbling windows

Accepted for the local engine.

## Problem

A fast producer can close a window before a slow producer catches up. Coordinate event time across partitions and retain a restartable checkpoint after each batch.

## Decision

Use the smallest partition maximum minus delay as a watermark with a floor of -1. Close a half-open window when its end reaches the watermark. Ignore replayed offsets and reject gaps. Copy checkpoint state before applying events, so failed batches do not mutate the caller’s state.

## Consequences

A silent partition can stall the watermark and accumulate unbounded state. With E events, P partitions and W open windows, scans cost up to O(E × (P + W)) plus output sorting. Use trusted checkpoints and immutable offsets. A durable consumer must commit output and checkpoint together to avoid duplicate side effects.

## Validation

100 generated histories compare uninterrupted execution with checkpoint recovery and one redelivery. Counts must be conserved across closed, open and late records.
