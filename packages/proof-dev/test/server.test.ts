import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDevServer } from "../src/server.js";

const GAUNTLET = `
import { createProofGraph, createProofNode, assert } from "proof-core";
export const graph = createProofGraph("sample", [
  createProofNode("a", "A", [], ["assertion"]),
  createProofNode("b", "B", ["a"], ["assertion"]),
]);
export const tests = {
  a: (ctx) => assert(ctx, true, "a ok"),
  b: (ctx) => assert(ctx, true, "b ok"),
};
`;

describe("dev server", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "proof-dev-"));
    await writeFile(join(dir, "gauntlet.js"), GAUNTLET);
  });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("serves HTML and JSON report", async () => {
    const ds = createDevServer({ root: dir, port: 0 });
    await ds.start();
    await new Promise((r) => setTimeout(r, 300));
    const addr = ds.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const html = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.text());
    expect(html).toContain("ProofRunner");
    const report = await fetch(`http://127.0.0.1:${port}/report`).then((r) => r.json());
    expect(report.status).toBe("passed");
    expect(report.summary.passed).toBe(2);
    await ds.stop();
  });

  it("re-runs on file change", async () => {
    const ds = createDevServer({ root: dir, port: 0, debounceMs: 50 });
    await ds.start();
    await new Promise((r) => setTimeout(r, 300));
    const addr = ds.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    await writeFile(join(dir, "gauntlet.js"), GAUNTLET.replace("a ok", "a ok v2"));
    await new Promise((r) => setTimeout(r, 500));
    const report = await fetch(`http://127.0.0.1:${port}/report`).then((r) => r.json());
    expect(report.status).toBe("passed");
    await ds.stop();
  });
});

describe("browser UI", () => {
  it("serves proof-map and artifact viewer markup", async () => {
    const dir = await mkdtemp(join(tmpdir(), "proof-ui-"));
    await writeFile(join(dir, "gauntlet.js"), GAUNTLET);
    const ds = createDevServer({ root: dir, port: 0 });
    await ds.start();
    await new Promise((r) => setTimeout(r, 300));
    const addr = ds.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const html = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.text());
    expect(html).toContain("proof map");
    expect(html).toContain("Artifacts");
    expect(html).toContain("<svg");
    const report = await fetch(`http://127.0.0.1:${port}/report`).then((r) => r.json());
    expect(report.results[0].prerequisites).toEqual([]);
    expect(report.results[1].prerequisites).toEqual(["a"]);
    await ds.stop();
    await rm(dir, { recursive: true, force: true });
  });
});

describe("dev server CLI args", () => {
  it("parses --file, --root, --port, --host and --help", async () => {
    const { parseDevArgs } = await import("../src/server.js");
    const opts = parseDevArgs(["examples/sample", "--file=custom.js", "--port=8080", "--host=0.0.0.0"]);
    expect(opts.root).toBe("examples/sample");
    expect(opts.file).toBe("custom.js");
    expect(opts.port).toBe(8080);
    expect(opts.host).toBe("0.0.0.0");
    expect(parseDevArgs(["--help"]).help).toBe(true);
    expect(parseDevArgs([]).file).toBe("gauntlet.js");
    expect(() => parseDevArgs(["--port=abc"])).toThrow(/invalid port/);
  });

  it("serves a custom gauntlet file via --file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "proof-dev-file-"));
    await writeFile(join(dir, "custom.js"), GAUNTLET);
    const ds = createDevServer({ root: dir, file: "custom.js", port: 0 });
    await ds.start();
    await new Promise((r) => setTimeout(r, 300));
    const addr = ds.server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    const report = await fetch(`http://127.0.0.1:${port}/report`).then((r) => r.json());
    expect(report.status).toBe("passed");
    await ds.stop();
    await rm(dir, { recursive: true, force: true });
  });
});
