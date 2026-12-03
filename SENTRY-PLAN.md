# ProofRunner

> A browser-based test runner where each passing proof artifact (assertion, screenshot, trace) unlocks the next path in a gauntlet, making proof itself the mechanic rather than a passive report.

Task: ProofRunner: browser runner where proof artifacts unlock paths; better than generic runners by making proof the mechanic #game #web _(idea from Jarvis)_

## Why it is better than what exists
- uvu: adds proof-artifact gating instead of a flat pass/fail list
- testplane/hermione: lighter, zero-config browser runner with no external test-cloud dependency
- wasm-server-runner: serves and runs proofs in-browser with live reload instead of just serving files
- browserstack-runner: runs fully locally with no paid service required
- browser-perf-runner: turns performance/proof results into unlockable paths instead of a CI badge

## Features
- Proof gauntlet: tests are nodes in a graph; a node unlocks only when its prerequisite proofs pass
- Proof artifacts: every passing test emits a signed artifact (assertion log, DOM snapshot, console trace) stored in-browser and exportable as JSON
- Live-reload dev server: edit code, proofs re-run automatically in the browser
- CLI + library API: run headless from the terminal and import as a module
- Zero-config default: zero-dependency runner with sensible defaults, optional config file
- Pluggable reporters: console, JSON, and HTML proof-map views

## Stack
TypeScript + Node.js (Vite-style dev server, no paid services); core logic in a framework-free package with a thin browser UI

## Becoming a plugin
Core runner is a standalone TypeScript package (proof-core) with a stable run() API; the browser UI and CLI are thin wrappers, so it can be wrapped as a VS Code/browser extension or npm plugin by importing proof-core and rendering its artifact stream

## Steps
- [x] 1. Scaffold npm project with TypeScript, vitest, and a proof-core package; run tests to confirm green
- [x] 2. Define the proof graph schema (nodes, prerequisites, artifact types) and validate it with a unit test
- [x] 3. Implement the proof runner: execute tests in order, gate nodes on prerequisite artifacts, emit a run report
- [x] 4. Add artifact capture: record assertion logs, DOM snapshots, and console traces per passing test
- [x] 5. Build the local dev server with live reload that re-runs proofs on file change
- [x] 6. Add CLI entry point (proof-runner run) with console and JSON reporters
- [x] 7. Build the browser UI: proof-map view showing unlocked/locked paths and artifact viewer
- [x] 8. Add HTML report export of the full proof gauntlet
- [x] 9. Write integration test: run a sample gauntlet end-to-end and assert artifact gating
- [x] 10. Document the plugin API (proof-core run() and artifact stream) in the README
- [x] 11. Write README: install, run locally, run headless, and how to wrap as a plugin
- [x] 12. Wrap gauntlet-file loading in a friendly error ('gauntlet file not found: <path>') with exit 1
- [x] 13. Fix CLI help text to match README (0 pass, 1 fail, 2 bad args) and mention exit 2
- [x] 14. Add polling fallback or document the live-reload watcher limitation for 9p/mounted filesystems
- [ ] 15. Make dev server accept --file flag consistently with the CLI
