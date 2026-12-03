import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs, main, USAGE } from "../src/cli.ts";
import { renderConsole, renderJson } from "../src/reporters.ts";
import type { RunReport } from "proof-core";

describe("parseArgs", () => {
  it("parses defaults", () => {
    const o = parseArgs([]);
    expect(o.reporter).toBe("console");
    expect(o.file).toBe("gauntlet.js");
  });
  it("parses positional root and flags", () => {
    const o = parseArgs(["/tmp/x", "--json", "--file=g.js"]);
    expect(o.root).toBe("/tmp/x");
    expect(o.reporter).toBe("json");
    expect(o.file).toBe("g.js");
  });
  it("rejects unknown reporter", () => {
    expect(() => parseArgs(["--reporter=xml"])).toThrow();
  });
});

describe("reporters", () => {
  const report: RunReport = {
    graphName: "g", startedAt: "", finishedAt: "", status: "failed",
    results: [
      { id: "a", title: "A", prerequisites: [], status: "passed", durationMs: 1, artifacts: [] },
      { id: "b", title: "B", prerequisites: ["a"], status: "failed", durationMs: 2, artifacts: [], error: "boom" },
      { id: "c", title: "C", prerequisites: ["b"], status: "locked", durationMs: 0, artifacts: [], lockedReason: "prereq failed" },
    ],
    summary: { total: 3, passed: 1, failed: 1, locked: 1 }, errors: [],
  };
  it("console renders statuses", () => {
    const out = renderConsole(report);
    expect(out).toContain("✓ A");
    expect(out).toContain("✗ B");
    expect(out).toContain("locked: prereq failed");
  });
  it("json renders parseable report", () => {
    const parsed = JSON.parse(renderJson(report));
    expect(parsed.summary.total).toBe(3);
  });
});

describe("main", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "proof-cli-"));
    writeFileSync(join(dir, "gauntlet.js"), `
      import { createProofGraph, createProofNode } from "proof-core";
      const graph = createProofGraph("sample", [
        createProofNode("a", "A", [], ["assertion"]),
        createProofNode("b", "B", ["a"], []),
      ]);
      const tests = {
        a: (ctx) => ctx.recordArtifact("assertion", { ok: true }),
        b: () => {},
      };
      export default { graph, tests };
    `);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("runs a gauntlet and returns 0", async () => {
    const code = await main(["run", dir, "--json"]);
    expect(code).toBe(0);
  });
  it("help returns 0", async () => {
    expect(await main(["--help"])).toBe(0);
  });
});

describe("html report export", () => {
  it("writes an HTML report via --html", async () => {
    const { mkdtempSync, writeFileSync, readFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "proof-cli-html-"));
    writeFileSync(join(dir, "gauntlet.js"), `
      import { createProofGraph, createProofNode } from "proof-core";
      export default {
        graph: createProofGraph("g", [createProofNode("a", "A", [], [])]),
        tests: { a: () => {} },
      };
    `);
    const out = join(dir, "report.html");
    const code = await main(["run", dir, "--html=" + out]);
    expect(code).toBe(0);
    const html = readFileSync(out, "utf-8");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("ProofRunner");
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("missing gauntlet file", () => {
  it("exits 1 with friendly error", async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "proof-cli-missing-"));
    const code = await main(["run", dir]);
    expect(code).toBe(1);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe("help text", () => {
  it("documents exit codes 0, 1 and 2", () => {
    expect(USAGE).toContain("0");
    expect(USAGE).toContain("1");
    expect(USAGE).toContain("2");
    expect(USAGE).toMatch(/bad arguments/);
  });
});
