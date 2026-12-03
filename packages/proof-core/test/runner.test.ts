import { describe, it, expect } from "vitest";
import { run, createProofGraph, createProofNode } from "../src";

describe("run", () => {
  it("passes a linear gauntlet and emits artifacts", async () => {
    const graph = createProofGraph("g", [
      createProofNode("a", "A", [], ["assertion"]),
      createProofNode("b", "B", ["a"], ["assertion"]),
    ]);
    const report = await run(graph, {
      tests: {
        a: (ctx) => ctx.recordArtifact("assertion", "a ok"),
        b: (ctx) => ctx.recordArtifact("assertion", "b ok"),
      },
    });
    expect(report.status).toBe("passed");
    expect(report.summary).toEqual({ total: 2, passed: 2, failed: 0, locked: 0 });
    expect(report.results[0].artifacts[0].data).toBe("a ok");
  });

  it("locks downstream nodes when a prerequisite fails", async () => {
    const graph = createProofGraph("g", [
      createProofNode("a", "A", [], ["assertion"]),
      createProofNode("b", "B", ["a"], ["assertion"]),
      createProofNode("c", "C", ["b"], ["assertion"]),
    ]);
    const report = await run(graph, {
      tests: {
        a: () => { throw new Error("boom"); },
        b: (ctx) => ctx.recordArtifact("assertion", "b"),
        c: (ctx) => ctx.recordArtifact("assertion", "c"),
      },
    });
    expect(report.status).toBe("failed");
    expect(report.results.find((r) => r.id === "a")?.status).toBe("failed");
    expect(report.results.find((r) => r.id === "b")?.status).toBe("locked");
    expect(report.results.find((r) => r.id === "c")?.status).toBe("locked");
  });

  it("fails a node missing required artifacts", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["trace"])]);
    const report = await run(graph, { tests: { a: () => {} } });
    expect(report.results[0].status).toBe("failed");
    expect(report.results[0].error).toContain("trace");
  });

  it("fails a node with no registered test", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], [])]);
    const report = await run(graph, { tests: {} });
    expect(report.results[0].status).toBe("failed");
  });

  it("returns invalid report for a bad graph", async () => {
    const report = await run({ name: "", nodes: [] } as any, { tests: {} });
    expect(report.status).toBe("invalid");
    expect(report.errors.length).toBeGreaterThan(0);
  });

  it("runs independent nodes in topological order", async () => {
    const graph = createProofGraph("g", [
      createProofNode("c", "C", ["b"], []),
      createProofNode("a", "A", [], []),
      createProofNode("b", "B", ["a"], []),
    ]);
    const report = await run(graph, { tests: { a: () => {}, b: () => {}, c: () => {} } });
    expect(report.results.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });
});
