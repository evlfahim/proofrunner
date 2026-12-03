# ProofRunner

A browser-based test runner where each passing proof artifact (assertion, screenshot, trace) unlocks the next path in a gauntlet. Proof is the mechanic, not a passive report.

## Plugin API

The core runner is a framework-free TypeScript package, `proof-core`, with a stable `run()` API. The browser UI and CLI are thin wrappers around it, so ProofRunner can be wrapped as a VS Code extension, browser extension, or npm plugin by importing `proof-core` and rendering its artifact stream.

### Install

```bash
npm install proof-core
```

### `run()`

```ts
import { run, createProofGraph, createProofNode } from "proof-core";

const graph = createProofGraph("my-gauntlet", [
  createProofNode("a", "Assertion", [], ["assertion"]),
  createProofNode("b", "Trace", ["a"], ["trace"]),
]);

const report = await run(graph, {
  tests: {
    a: (ctx) => {
      ctx.recordArtifact("assertion", { message: "ok", passed: true });
    },
    b: (ctx) => {
      ctx.recordArtifact("trace", { steps: ["x"] });
    },
  },
});
```

`run(graph, options)`:

- `graph` — a `ProofGraph` (`{ name, nodes }`). Each node has `id`, `title`, `prerequisites: string[]`, and `artifacts: ArtifactType[]` (the artifact types the node must emit to pass).
- `options.tests` — a map of node id → `TestFn`. A `TestFn` receives a `TestContext` and may be async.
- `options.now` — optional clock (`() => number`) for deterministic durations.

Returns a `RunReport`:

```ts
interface RunReport {
  graphName: string;
  startedAt: string;
  finishedAt: string;
  status: "passed" | "failed" | "invalid";
  results: NodeResult[];   // topological order
  summary: { total: number; passed: number; failed: number; locked: number };
  errors: string[];        // validation errors when status === "invalid"
}

interface NodeResult {
  id: string;
  title: string;
  prerequisites: string[];
  status: "passed" | "failed" | "locked";
  error?: string;
  durationMs: number;
  artifacts: ArtifactRecord[];
  lockedReason?: string;
}

interface ArtifactRecord {
  type: ArtifactType;   // "assertion" | "screenshot" | "trace" | "dom-snapshot" | "console-trace"
  data: unknown;
  capturedAt: string;   // ISO timestamp
}
```

Gating semantics: a node runs only when every prerequisite has passed. If a prerequisite fails or is locked, the node is marked `locked` with a `lockedReason`. A node that throws, or fails to emit a required artifact, is marked `failed`.

### TestContext

```ts
interface TestContext {
  node: ProofNode;
  artifacts: ArtifactRecord[];
  recordArtifact: (type: ArtifactType, data: unknown) => void;
}
```

Convenience helpers (also exported from `proof-core`):

- `assert(ctx, condition, message, opts?)` — records an `assertion` artifact and throws if the condition is false.
- `recordScreenshot(ctx, data, note?)` — records a `screenshot` artifact (data URL or descriptor).
- `recordTrace(ctx, steps)` — records a `trace` artifact.
- `captureDomSnapshot(ctx)` — records a `dom-snapshot` artifact (uses `document` when available, otherwise a note).
- `captureConsole(ctx, fn)` — runs `fn` and records a `console-trace` artifact from console output.
- `testWithCapture(fn)` — wraps a test to auto-capture console output and a DOM snapshot.

### Artifact stream

The dev server (`proof-dev`) streams the latest `RunReport` to browser clients over Server-Sent Events at `/events`:

```
data: {"graphName":"sample","status":"passed", ...}

```

Each message is a full `RunReport` JSON payload. Clients re-render on every message; the server re-runs the gauntlet (debounced) on file change and pushes a fresh report. Other endpoints:

- `GET /` — the proof-map UI (SVG DAG + artifact viewer)
- `GET /report` — the latest `RunReport` as JSON
- `GET /report.html` — a self-contained static HTML report

To build a plugin, consume the stream directly:

```ts
const es = new EventSource("http://127.0.0.1:5173/events");
es.onmessage = (e) => {
  const report = JSON.parse(e.data) as RunReport;
  // render proof-map, artifacts, etc.
};
```

Or call `run()` directly and render `report.results[].artifacts` yourself — no server required.

### Validation

`validateProofGraph(graph)` returns `{ valid, errors }` and checks: non-empty name, unique node ids, prerequisite references, self-references, and cycles. `run()` returns a report with `status: "invalid"` and the validation errors when the graph is invalid.

## Status

Core runner, CLI, dev server, browser UI, and HTML report export are implemented. See `SENTRY-PLAN.md` for the roadmap.
