# Changelog

All notable changes to ProofRunner are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-03

First public release.

### Added

- **Proof gauntlet** — tests are nodes in a graph; a node unlocks only when its prerequisite proofs pass.
- **Proof artifacts** — every passing test emits a signed artifact (assertion log, DOM snapshot, console trace, screenshot, trace) stored in-browser and exportable as JSON.
- **Live-reload dev server** — edit code, proofs re-run automatically in the browser (fs.watch with a 500 ms mtime-poll fallback for filesystems without recursive watch support).
- **CLI** — `proof-runner run [root]` with console and JSON reporters, `--html` self-contained HTML report export, and exit codes 0 (all pass) / 1 (failure or load error) / 2 (bad arguments).
- **Browser UI** — proof-map view (SVG DAG of unlocked/locked paths) with an artifact viewer, served at `/`.
- **HTML report export** — self-contained static HTML report at `/report.html` or via `--html`.
- **SSE artifact stream** — `/events` streams the latest `RunReport` to browser clients.
- **proof-core library API** — framework-free `run()` with a stable `RunReport` shape, validation, and convenience helpers (`assert`, `recordScreenshot`, `recordTrace`, `captureDomSnapshot`, `captureConsole`, `testWithCapture`).
- **Zero-config default** — zero-dependency runner with sensible defaults; optional config file.
- **Sample gauntlet** — `examples/sample` demonstrates the full flow.
