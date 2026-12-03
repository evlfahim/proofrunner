import { describe, it, expect, vi } from "vitest";
import { run } from "../src/runner";
import { createProofGraph, createProofNode } from "../src/index";
import { assert, captureConsole, captureDomSnapshot, recordScreenshot, recordTrace, testWithCapture } from "../src/capture";
import type { TestContext } from "../src/runner";

describe("artifact capture", () => {
  it("assert records assertion artifact and throws on failure", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["assertion"])]);
    const report = await run(graph, {
      tests: { a: (ctx) => assert(ctx, true, "ok", { expected: 1, actual: 1 }) },
    });
    expect(report.status).toBe("passed");
    expect(report.results[0].artifacts[0].type).toBe("assertion");
    expect((report.results[0].artifacts[0].data as any).passed).toBe(true);
  });

  it("assert throws and fails the node on false", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["assertion"])]);
    const report = await run(graph, { tests: { a: (ctx) => assert(ctx, false, "boom") } });
    expect(report.status).toBe("failed");
    expect(report.results[0].error).toBe("boom");
    expect(report.results[0].artifacts[0].type).toBe("assertion");
  });

  it("captureConsole records console-trace artifact", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["console-trace"])]);
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    const report = await run(graph, {
      tests: { a: async (ctx) => { await captureConsole(ctx, () => { console.log("hello", 42); }); } },
    });
    spy.mockRestore();
    expect(report.status).toBe("passed");
    const trace = report.results[0].artifacts.find((a) => a.type === "console-trace");
    expect((trace!.data as any).entries[0].args).toEqual(["hello", "42"]);
  });

  it("captureDomSnapshot records dom-snapshot artifact (no DOM)", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["dom-snapshot"])]);
    const report = await run(graph, { tests: { a: (ctx) => captureDomSnapshot(ctx) } });
    expect(report.status).toBe("passed");
    expect(report.results[0].artifacts[0].type).toBe("dom-snapshot");
  });

  it("recordScreenshot and recordTrace record artifacts", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["screenshot", "trace"])]);
    const report = await run(graph, {
      tests: { a: (ctx) => { recordScreenshot(ctx, "data:image/png;base64,x"); recordTrace(ctx, ["step1", "step2"]); } },
    });
    expect(report.status).toBe("passed");
    expect(report.results[0].artifacts.map((a) => a.type).sort()).toEqual(["screenshot", "trace"]);
  });

  it("testWithCapture auto-captures console and dom snapshot", async () => {
    const graph = createProofGraph("g", [createProofNode("a", "A", [], ["console-trace", "dom-snapshot"])]);
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const report = await run(graph, {
      tests: { a: testWithCapture((ctx) => { console.warn("w"); }) },
    });
    spy.mockRestore();
    expect(report.status).toBe("passed");
    const types = report.results[0].artifacts.map((a) => a.type);
    expect(types).toContain("console-trace");
    expect(types).toContain("dom-snapshot");
  });
});
