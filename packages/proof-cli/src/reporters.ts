import type { RunReport } from "proof-core";

export function renderConsole(report: RunReport): string {
  const lines: string[] = [];
  lines.push(`ProofRunner — ${report.graphName || "(unnamed)"}`);
  lines.push(`status: ${report.status}   ${report.summary.passed}/${report.summary.total} passed, ${report.summary.failed} failed, ${report.summary.locked} locked`);
  lines.push("");
  for (const r of report.results) {
    const icon = r.status === "passed" ? "✓" : r.status === "failed" ? "✗" : "🔒";
    lines.push(`${icon} ${r.title} [${r.id}] — ${r.status} (${r.durationMs}ms, ${r.artifacts.length} artifacts)`);
    if (r.error) lines.push(`    error: ${r.error}`);
    if (r.lockedReason) lines.push(`    locked: ${r.lockedReason}`);
  }
  if (report.errors.length > 0) {
    lines.push("");
    for (const e of report.errors) lines.push(`error: ${e}`);
  }
  return lines.join("\n");
}

export function renderJson(report: RunReport): string {
  return JSON.stringify(report, null, 2);
}

export type Reporter = "console" | "json";

export function render(report: RunReport, reporter: Reporter): string {
  return reporter === "json" ? renderJson(report) : renderConsole(report);
}
