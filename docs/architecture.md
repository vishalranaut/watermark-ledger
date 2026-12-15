# Execution model

```mermaid
flowchart TD
  A["JSON file or stdin"] --> B["Parse input"]
  B --> C["Validate watermarks input"]
  C --> D["tumbling windows"]
  D --> E["deduplication"]
  E --> F["checkpoint replay"]
  C -->|invalid| G["Exit with status 1"]
  F --> H["JSON result"]
```

Use the smallest partition maximum minus delay as a watermark with a floor of -1. Close a half-open window when its end reaches the watermark. Ignore replayed offsets and reject gaps. Copy checkpoint state before applying events, so failed batches do not mutate the caller’s state.

## Operating limits

A silent partition can stall the watermark and accumulate unbounded state. With E events, P partitions and W open windows, scans cost up to O(E × (P + W)) plus output sorting. Use trusted checkpoints and immutable offsets. A durable consumer must commit output and checkpoint together to avoid duplicate side effects.
