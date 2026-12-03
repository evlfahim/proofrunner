# ProofRunner

A browser-based test runner where each passing proof artifact (assertion, screenshot, trace) unlocks the next path in a gauntlet — proof itself is the mechanic, not a passive report.

## Why ProofRunner?

Most runners give you a flat pass/fail list. ProofRunner turns the run into a gauntlet: tests are nodes in a graph, and a node only runs once its prerequisite proofs pass. Every passing test emits a signed artifact (assertion log, DOM snapshot, console trace, screenshot, trace) that is stored in-browser and exportable as JSON.

| Alternative | What it does | What ProofRunner adds |
| --- | --- | --- |
| [uvu](https://github.com/lukeed/uvu) | Tiny, zero-dependency test runner | Proof-artifact gating instead of a flat pass/fail list |
| [testplane / hermione](https://github.com/testplane/hermione) | Browser test runners | Lighter, zero-config, no external test-cloud dependency |
| [wasm-server-runner](https://github.com/) | Serves and runs proofs in-browser | Live reload — proofs re-run automatically on file change |
| [browserstack-runner](https://github.com/) | Browser testing via paid service | Runs fully locally, no paid service required |
| [browser-perf-runner](https://github.com/) | Performance/proof results as a CI badge | Results become unlockable paths in a gauntlet, not just a badge |

## Features

- **Proof gauntlet** — tests are nodes in a graph; a node unlocks only when its prerequisite proofs pass.
- **Proof artifacts** — every passing test emits a signed artifact (assertion log, DOM snapshot, console trace, screenshot, trace) stored in-browser and exportable as JSON.
- **Live-reload dev server** — edit code, proofs re-run automatically in the browser.
- **CLI + library API** — run headless from the terminal and import as a module.
- **Zero-config default** — zero-dependency runner with sensible defaults, optional config file.
- **Pluggable reporters** — console, JSON, and HTML proof-map views.

## Install

```bash
npm install
```

Requires Node.js 22+ (uses `--experimental-strip-types` for the dev server). The workspace packages are `proof-core` (framework-free runner), `proof-dev` (dev server + browser UI + HTML report), and `proof-cli` (`proof-runner` command).

## Run locally (browser UI + live reload)

```bash
npm run dev -- examples/sample
```

This starts the dev server on `http://127.0.0.1:5173`. Options (same flags as the CLI): `--file=<name>` (gauntlet file, default `gauntlet.js`), `--root=<dir>` (default: cwd), `--port=<n>` (default 5173), `--host=<host>` (default 127.0.0.1), `-h/--help`. It serves:

- `GET /` — proof-map UI (SVG DAG of unlocked/locked paths + artifact viewer)
- `GET /report` — latest `RunReport` as JSON
- `GET /report.html` — self-contained static HTML report
- `GET /events` — Server-Sent Events stream of the latest report

Edit any file in the root directory and the gauntlet re-runs automatically (debounced); the UI and SSE clients update live.

**Watcher limitation:** `fs.watch` may not fire on some mounted filesystems (e.g. 9p mounts). The dev server therefore also polls the gauntlet file's mtime every 500 ms as a fallback, so live reload works regardless of filesystem support.

## Run headless (CLI)

```bash
npm run proof-runner -- run examples/sample
# or directly:
node packages/proof-cli/bin/proof-runner.js run examples/sample
```

Options:

- `--file=<name>` — gauntlet file (default: `gauntlet.js`)
- `--root=<dir>` — gauntlet directory (default: cwd)
- `--reporter=console|json` — output format (default: console)
- `--json` — shorthand for `--reporter=json`
- `--html=<file>` — write a self-contained HTML report to `<file>`

Exit codes: `0` if all nodes pass, `1` if any node fails or the gauntlet cannot be loaded, `2` on bad arguments.

A gauntlet file exports `{ graph, tests }` (default or named export):

```js
import { createProofGraph, createProofNode } from "proof-core";

const graph = createProofGraph("sample", [
  createProofNode("a", "Assertion", [], ["assertion"]),
  createProofNode("b", "Trace", ["a"], ["trace"]),
]);

const tests = {
  a: (ctx) => ctx.recordArtifact("assertion", { ok: true }),
  b: (ctx) => ctx.recordArtifact("trace", { steps: ["x"] }),
};

export default { graph, tests };
```

## Tests

```bash
npm test          # vitest
npm run typecheck # tsc --noEmit
npm run build     # build all workspaces
```

## How to wrap as a plugin

The core runner is a standalone, framework-free TypeScript package, `proof-core`, with a stable `run()` API. The browser UI and CLI are thin wrappers around it, so ProofRunner can be wrapped as a VS Code extension, browser extension, or npm plugin by importing `proof-core` and rendering its artifact stream.

### `run()`

```ts
import { run, createProofGraph, createProofNode } from "proof-core";

const graph = createProofGraph("my-gauntlet", [
  createProofNode("a", "Assertion", [], ["assertion"]),
  createProofNode("b", "Trace", ["a"], ["trace"]),
]);

const report = await run(graph, {
  tests: {
    a: (ctx) => { ctx.recordArtifact("assertion", { message: "ok", passed: true }); },
    b: (ctx) => { ctx.recordArtifact("trace", { steps: ["x"] }); },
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

Each message is a full `RunReport` JSON payload. Clients re-render on every message; the server re-runs the gauntlet (debounced) on file change and pushes a fresh report.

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

## Development

```bash
npm test          # vitest
npm run typecheck # tsc --noEmit
npm run build     # build all workspaces
```

## Status

Core runner, CLI, dev server, browser UI, and HTML report export are implemented. See `SENTRY-PLAN.md` for the roadmap.
