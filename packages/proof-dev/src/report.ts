/**
 * Static HTML report export of a full proof gauntlet run.
 * Self-contained (inline CSS/SVG, no external assets) so it can be opened
 * in any browser or archived as a single file.
 */
import type { RunReport, NodeResult } from "proof-core";

function esc(s: unknown): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function depthOf(nodes: NodeResult[], id: string, memo: Map<string, number>, seen: Set<string>): number {
  if (memo.has(id)) return memo.get(id)!;
  if (seen.has(id)) return 0;
  seen.add(id);
  const n = nodes.find((x) => x.id === id);
  const prereqs = n?.prerequisites ?? [];
  const d = prereqs.length ? 1 + Math.max(...prereqs.map((p) => depthOf(nodes, p, memo, new Set(seen)))) : 0;
  memo.set(id, d);
  return d;
}

function statusColor(s: string): { fill: string; stroke: string } {
  if (s === "passed") return { fill: "#14532d", stroke: "#22c55e" };
  if (s === "failed") return { fill: "#7f1d1d", stroke: "#ef4444" };
  return { fill: "#3f3f46", stroke: "#6b7280" };
}

function renderMap(nodes: NodeResult[]): string {
  if (!nodes.length) return `<text x="10" y="30" fill="#9ca3af">No nodes</text>`;
  const memo = new Map<string, number>();
  for (const n of nodes) depthOf(nodes, n.id, memo, new Set());
  const maxDepth = Math.max(...memo.values());
  const cols = maxDepth + 1;
  const W = 800;
  const H = Math.max(220, nodes.length * 70 + 60);
  const colW = W / cols;
  const byLayer = new Map<number, NodeResult[]>();
  for (const n of nodes) {
    const d = memo.get(n.id) ?? 0;
    if (!byLayer.has(d)) byLayer.set(d, []);
    byLayer.get(d)!.push(n);
  }
  const pos = new Map<string, { x: number; y: number }>();
  for (const [d, list] of byLayer) {
    const rowH = H / Math.max(list.length, 1);
    list.forEach((n, i) => pos.set(n.id, { x: d * colW + colW / 2, y: rowH * (i + 0.5) }));
  }
  let html = "";
  for (const n of nodes) {
    for (const p of n.prerequisites ?? []) {
      const a = pos.get(p), b = pos.get(n.id);
      if (!a || !b) continue;
      const pr = nodes.find((x) => x.id === p);
      const ok = pr?.status === "passed";
      html += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${ok ? "#22c55e" : "#4b5563"}" stroke-width="2" ${ok ? "" : 'stroke-dasharray="5 4"'}/>`;
    }
  }
  for (const n of nodes) {
    const p = pos.get(n.id);
    if (!p) continue;
    const w = Math.min(colW - 16, 150), h = 44;
    const c = statusColor(n.status);
    const title = n.title.length > 20 ? n.title.slice(0, 19) + "…" : n.title;
    html += `<g><rect x="${p.x - w / 2}" y="${p.y - h / 2}" width="${w}" height="${h}" rx="8" fill="${c.fill}" stroke="${c.stroke}" stroke-width="2"/>` +
      `<text x="${p.x}" y="${p.y - 4}" text-anchor="middle" fill="#e6e6e6" font-size="12" font-weight="600">${esc(title)}</text>` +
      `<text x="${p.x}" y="${p.y + 13}" text-anchor="middle" fill="#9ca3af" font-size="10">${esc(n.status)} · ${n.artifacts.length} art</text></g>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="proof map" style="display:block;width:100%;height:auto">${html}</svg>`;
}

function renderArtifacts(n: NodeResult): string {
  if (!n.artifacts.length) return `<div class="empty">No artifacts.</div>`;
  return n.artifacts.map((a) => {
    const img = a.type === "screenshot" && a.data && typeof a.data === "object" && typeof (a.data as { data?: unknown }).data === "string" && (a.data as { data: string }).data.startsWith("data:")
      ? `<img src="${esc((a.data as { data: string }).data)}" alt="screenshot"/>` : "";
    const body = typeof a.data === "string" ? a.data : JSON.stringify(a.data, null, 2);
    return `<div class="artifact"><div class="atype">${esc(a.type)}</div>${img}<pre>${esc(body)}</pre></div>`;
  }).join("");
}

export function renderHtmlReport(report: RunReport): string {
  const nodes = report.results ?? [];
  const statusClass = report.status;
  const nodeSections = nodes.map((n) => {
    const err = n.error ? `<div class="err">${esc(n.error)}</div>` : "";
    const locked = n.lockedReason ? `<div class="err">${esc(n.lockedReason)}</div>` : "";
    return `<section class="node"><h3><span class="pill ${esc(n.status)}">${esc(n.status)}</span> ${esc(n.title)} <span class="id">[${esc(n.id)}]</span></h3>` +
      `<div class="meta">${n.durationMs}ms · ${n.artifacts.length} artifacts</div>${err}${locked}${renderArtifacts(n)}</section>`;
  }).join("");
  const errors = (report.errors ?? []).length
    ? `<section class="errors"><h2>Errors</h2><ul>${report.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></section>` : "";
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>ProofRunner — ${esc(report.graphName)}</title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui;max-width:1100px;margin:1.5rem auto;padding:0 1rem;background:#0f1115;color:#e6e6e6}
h1{font-size:1.4rem;margin:0 0 .25rem}
.pill{display:inline-block;padding:.1rem .5rem;border-radius:1rem;font-size:.75rem;margin-right:.4rem}
.passed{background:#14532d;color:#bbf7d0}.failed{background:#7f1d1d;color:#fecaca}.locked{background:#3f3f46;color:#d4d4d8}.invalid{background:#7f1d1d;color:#fecaca}
.meta{color:#9ca3af;font-size:.8rem;margin:.25rem 0 .75rem}
#map{background:#17181d;border:1px solid #26272e;border-radius:.5rem;padding:.5rem;overflow:auto;margin:1rem 0}
.node{background:#17181d;border:1px solid #26272e;border-radius:.5rem;padding:.75rem;margin:.75rem 0}
.node h3{font-size:.95rem;margin:0 0 .25rem}
.id{color:#6b7280;font-size:.75rem}
.artifact{border:1px solid #26272e;border-radius:.4rem;padding:.5rem;margin:.5rem 0;background:#101116}
.artifact .atype{font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:#fbbf24}
.artifact pre{white-space:pre-wrap;word-break:break-word;font-size:.72rem;color:#d1d5db;margin:.35rem 0 0;max-height:260px;overflow:auto}
.artifact img{max-width:100%;border-radius:.3rem;margin-top:.35rem}
.empty{color:#6b7280;font-size:.85rem}
.err{color:#fca5a5;font-size:.8rem;margin-top:.25rem}
.errors{background:#2a1215;border:1px solid #7f1d1d;border-radius:.5rem;padding:.75rem;margin:1rem 0}
.errors h2{font-size:.95rem;margin:0 0 .5rem;color:#fecaca}
.errors li{color:#fecaca;font-size:.85rem}
</style></head><body>
<h1>ProofRunner <span class="pill ${esc(statusClass)}">${esc(report.status)}</span></h1>
<div class="meta">${esc(report.graphName || "(unnamed)")} — ${report.summary.passed}/${report.summary.total} passed, ${report.summary.failed} failed, ${report.summary.locked} locked — ${esc(report.finishedAt)}</div>
<div id="map">${renderMap(nodes)}</div>
<h2>Nodes</h2>
${nodeSections}
${errors}
</body></html>`;
}
