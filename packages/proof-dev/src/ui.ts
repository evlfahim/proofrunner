/**
 * Browser UI for ProofRunner: proof-map view + artifact viewer.
 * Served by the dev server; renders the RunReport pushed over SSE.
 */
export const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>ProofRunner</title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui;max-width:1200px;margin:1.5rem auto;padding:0 1rem;background:#0f1115;color:#e6e6e6}
h1{font-size:1.3rem;margin:0 0 .25rem} .pill{display:inline-block;padding:.1rem .5rem;border-radius:1rem;font-size:.75rem;margin-left:.5rem}
.passed{background:#14532d;color:#bbf7d0}.failed{background:#7f1d1d;color:#fecaca}.locked{background:#3f3f46;color:#d4d4d8}.invalid{background:#7f1d1d;color:#fecaca}
.meta{color:#9ca3af;font-size:.8rem;margin-bottom:1rem}
.layout{display:grid;grid-template-columns:1fr 340px;gap:1rem}
@media(max-width:900px){.layout{grid-template-columns:1fr}}
#map{background:#17181d;border:1px solid #26272e;border-radius:.5rem;padding:.5rem;overflow:auto}
#map svg{display:block;width:100%;height:auto}
.node-rect{cursor:pointer;transition:filter .15s}
.node-rect:hover{filter:brightness(1.3)}
.node-rect.selected{stroke:#fbbf24;stroke-width:3}
#viewer{background:#17181d;border:1px solid #26272e;border-radius:.5rem;padding:.75rem;min-height:200px}
#viewer h2{font-size:.95rem;margin:0 0 .5rem}
.artifact{border:1px solid #26272e;border-radius:.4rem;padding:.5rem;margin:.5rem 0;background:#101116}
.artifact .atype{font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:#fbbf24}
.artifact pre{white-space:pre-wrap;word-break:break-word;font-size:.72rem;color:#d1d5db;margin:.35rem 0 0;max-height:220px;overflow:auto}
.artifact img{max-width:100%;border-radius:.3rem;margin-top:.35rem}
.empty{color:#6b7280;font-size:.85rem}
.err{color:#fca5a5;font-size:.8rem;margin-top:.25rem}
</style></head><body>
<h1>ProofRunner <span id="status" class="pill"></span></h1>
<div class="meta" id="meta"></div>
<div class="layout">
  <div id="map"><svg id="svg" viewBox="0 0 800 400" role="img" aria-label="proof map"></svg></div>
  <div id="viewer"><h2>Artifacts</h2><div id="viewer-body" class="empty">Select a node to inspect its artifacts.</div></div>
</div>
<script>
const es = new EventSource('/events');
let lastReport = null, selectedId = null;
es.onmessage = (e) => { lastReport = JSON.parse(e.data); render(); };
es.onerror = () => { document.getElementById('meta').textContent = 'reconnecting…'; };

function esc(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function render(){
  const r = lastReport; if (!r) return;
  const s = document.getElementById('status');
  s.textContent = r.status; s.className = 'pill ' + r.status;
  document.getElementById('meta').textContent =
    r.graphName + ' — ' + r.summary.passed + '/' + r.summary.total + ' passed, ' +
    r.summary.failed + ' failed, ' + r.summary.locked + ' locked — ' + r.finishedAt;
  renderMap(r);
  renderViewer(r);
}

function renderMap(r){
  const svg = document.getElementById('svg');
  const nodes = r.results || [];
  if (!nodes.length) { svg.innerHTML = '<text x="10" y="30" fill="#9ca3af">No nodes</text>'; return; }
  // compute layers from prerequisites embedded in report nodes (server attaches prerequisites)
  const depth = new Map();
  const visit = (id, seen) => {
    if (depth.has(id)) return depth.get(id);
    if (seen.has(id)) return 0;
    seen.add(id);
    const n = nodes.find(x => x.id === id);
    const prereqs = (n && n.prerequisites) || [];
    const d = prereqs.length ? 1 + Math.max(...prereqs.map(p => visit(p, new Set(seen)))) : 0;
    depth.set(id, d);
    return d;
  };
  for (const n of nodes) visit(n.id, new Set());
  const maxDepth = Math.max(...depth.values());
  const cols = maxDepth + 1;
  const W = 800, H = Math.max(220, (nodes.length * 70) + 60);
  const colW = W / cols;
  const byLayer = new Map();
  for (const n of nodes) {
    const d = depth.get(n.id) ?? 0;
    if (!byLayer.has(d)) byLayer.set(d, []);
    byLayer.get(d).push(n);
  }
  const pos = new Map();
  for (const [d, list] of byLayer) {
    const rowH = H / Math.max(list.length, 1);
    list.forEach((n, i) => pos.set(n.id, { x: d * colW + colW / 2, y: rowH * (i + 0.5) }));
  }
  let html = '';
  // edges
  for (const n of nodes) {
    const prereqs = n.prerequisites || [];
    for (const p of prereqs) {
      const a = pos.get(p), b = pos.get(n.id);
      if (!a || !b) continue;
      const pr = nodes.find(x => x.id === p);
      const ok = pr && pr.status === 'passed';
      html += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + (ok ? '#22c55e' : '#4b5563') + '" stroke-width="2" stroke-dasharray="' + (ok ? 'none' : '5 4') + '"/>';
    }
  }
  // nodes
  for (const n of nodes) {
    const p = pos.get(n.id); if (!p) continue;
    const w = Math.min(colW - 16, 150), h = 44;
    const fill = n.status === 'passed' ? '#14532d' : n.status === 'failed' ? '#7f1d1d' : '#3f3f46';
    const stroke = n.status === 'passed' ? '#22c55e' : n.status === 'failed' ? '#ef4444' : '#6b7280';
    const sel = selectedId === n.id ? ' selected' : '';
    html += '<g class="node-rect' + sel + '" data-id="' + esc(n.id) + '">' +
      '<rect x="' + (p.x - w/2) + '" y="' + (p.y - h/2) + '" width="' + w + '" height="' + h + '" rx="8" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2"/>' +
      '<text x="' + p.x + '" y="' + (p.y - 4) + '" text-anchor="middle" fill="#e6e6e6" font-size="12" font-weight="600">' + esc(n.title.length > 20 ? n.title.slice(0, 19) + '…' : n.title) + '</text>' +
      '<text x="' + p.x + '" y="' + (p.y + 13) + '" text-anchor="middle" fill="#9ca3af" font-size="10">' + esc(n.status) + ' · ' + n.artifacts.length + ' art</text>' +
      '</g>';
  }
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.innerHTML = html;
  svg.querySelectorAll('.node-rect').forEach(g => g.addEventListener('click', () => {
    selectedId = g.getAttribute('data-id');
    renderMap(lastReport); renderViewer(lastReport);
  }));
}

function renderViewer(r){
  const body = document.getElementById('viewer-body');
  const n = (r.results || []).find(x => x.id === selectedId);
  if (!n) { body.className = 'empty'; body.innerHTML = 'Select a node to inspect its artifacts.'; return; }
  document.querySelector('#viewer h2').textContent = n.title + ' (' + n.id + ')';
  let html = '<div class="meta">' + esc(n.status) + ' · ' + n.durationMs + 'ms · ' + n.artifacts.length + ' artifacts</div>';
  if (n.error) html += '<div class="err">' + esc(n.error) + '</div>';
  if (n.lockedReason) html += '<div class="err">' + esc(n.lockedReason) + '</div>';
  if (!n.artifacts.length) html += '<div class="empty">No artifacts.</div>';
  for (const a of n.artifacts) {
    html += '<div class="artifact"><div class="atype">' + esc(a.type) + '</div>';
    if (a.type === 'screenshot' && a.data && typeof a.data === 'object' && typeof a.data.data === 'string' && a.data.data.startsWith('data:')) {
      html += '<img src="' + esc(a.data.data) + '" alt="screenshot"/>';
    }
    html += '<pre>' + esc(typeof a.data === 'string' ? a.data : JSON.stringify(a.data, null, 2)) + '</pre></div>';
  }
  body.className = ''; body.innerHTML = html;
}
</script></body></html>`;
