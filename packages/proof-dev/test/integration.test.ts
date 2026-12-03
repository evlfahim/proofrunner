import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { runGauntlet } from "../src/gauntlet.js";

const execFileP = promisify(execFile);
const ROOT = resolve(__dirname, "../../..");
const SAMPLE = join(ROOT, "examples", "sample");
const CORE_URL = pathToFileURL(join(ROOT, "packages", "proof-core", "src", "index.ts")).href;

describe("integration: sample gauntlet end-to-end", () => {
  it("runs examples/sample/gauntlet.js and passes with artifacts", async () => {
    const report = await runGauntlet(SAMPLE);
    expect(report.status).toBe("passed");
    expect(report.summary).toEqual({ total: 2, passed: 2, failed: 0, locked: 0 });
    const a = report.results.find((r) => r.id === "a")!;
    const b = report.results.find((r) => r.id === "b")!;
    expect(a.artifacts.some((x) => x.type === "assertion")).toBe(true);
    expect(b.artifacts.some((x) => x.type === "trace")).toBe(true);
    expect(b.prerequisites).toEqual(["a"]);
  });

  it("gates dependent nodes on prerequisite artifacts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "proof-it-"));
    try {
      await writeFile(join(dir, "gauntlet.js"), `
import { createProofGraph, createProofNode } from "${CORE_URL}";
export const graph = createProofGraph("gating", [
  createProofNode("a", "A", [], ["assertion"]),
  createProofNode("b", "B", ["a"], ["trace"]),
  createProofNode("c", "C", ["b"], ["assertion"]),
]);
export const tests = {
  a: (ctx) => { throw new Error("a exploded"); },
  b: (ctx) => ctx.recordArtifact("trace", { steps: ["x"] }),
  c: (ctx) => ctx.recordArtifact("assertion", { ok: true }),
};
`);
      const report = await runGauntlet(dir);
      expect(report.status).toBe("failed");
      const a = report.results.find((r) => r.id === "a")!;
      const b = report.results.find((r) => r.id === "b")!;
      const c = report.results.find((r) => r.id === "c")!;
      expect(a.status).toBe("failed");
      expect(a.error).toContain("a exploded");
      expect(b.status).toBe("locked");
      expect(b.lockedReason).toContain("a");
      expect(c.status).toBe("locked");
      expect(c.lockedReason).toContain("b");
      expect(report.summary).toEqual({ total: 3, passed: 0, failed: 1, locked: 2 });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("CLI runs the sample gauntlet end-to-end (exit 0, console output)", async () => {
    const { stdout } = await execFileP(process.execPath, [
      join(ROOT, "packages", "proof-cli", "bin", "proof-runner.js"),
      "run", SAMPLE,
    ]);
    expect(stdout).toMatch(/passed|✓/);
  }, 30000);

  it("CLI exits 1 and reports JSON when a prerequisite fails", async () => {
    const dir = await mkdtemp(join(tmpdir(), "proof-it-cli-"));
    try {
      await writeFile(join(dir, "gauntlet.js"), `
import { createProofGraph, createProofNode } from "${CORE_URL}";
export const graph = createProofGraph("gating", [
  createProofNode("a", "A", [], ["assertion"]),
  createProofNode("b", "B", ["a"], ["trace"]),
]);
export const tests = {
  a: () => { throw new Error("boom"); },
  b: (ctx) => ctx.recordArtifact("trace", { steps: [] }),
};
`);
      let code = 0;
      let stdout = "";
      try {
        const r = await execFileP(process.execPath, [
          join(ROOT, "packages", "proof-cli", "bin", "proof-runner.js"),
          "run", dir, "--json",
        ]);
        stdout = r.stdout;
      } catch (e: any) {
        code = e.code ?? 1;
        stdout = e.stdout ?? "";
      }
      expect(code).toBe(1);
      const report = JSON.parse(stdout);
      expect(report.status).toBe("failed");
      expect(report.results.find((r: any) => r.id === "b").status).toBe("locked");
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30000);
});
