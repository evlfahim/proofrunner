import { describe, it, expect } from "vitest";
import { renderHtmlReport } from "../src/report.ts";
import type { RunReport } from "proof-core";

const report: RunReport = {
  graphName: "sample", startedAt: "2026-01-01T00:00:00Z", finishedAt: "2026-01-01T00:00:01Z",
  status: "failed",
  results: [
    { id: "a", title: "A", prerequisites: [], status: "passed", durationMs: 5, artifacts: [{ type: "assertion", data: { ok: true }, capturedAt: "2026-01-01T00:00:00Z" }] },
    { id: "b", title: "B", prerequisites: ["a"], status: "failed", durationMs: 3, artifacts: [], error: "boom" },
    { id: "c", title: "C", prerequisites: ["b"], status: "locked", durationMs: 0, artifacts: [], lockedReason: "prereq failed" },
  ],
  summary: { total: 3, passed: 1, failed: 1, locked: 1 }, errors: [],
};

describe("renderHtmlReport", () => {
  it("renders a self-contained HTML document", () => {
    const html = renderHtmlReport(report);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("ProofRunner");
    expect(html).toContain("sample");
    expect(html).toContain("<svg");
    expect(html).toContain("A");
    expect(html).toContain("boom");
    expect(html).toContain("prereq failed");
    expect(html).toContain("assertion");
  });
  it("escapes HTML in titles and errors", () => {
    const r = { ...report, results: [{ ...report.results[0], title: "<script>", error: "<b>" }] };
    const html = renderHtmlReport(r);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
