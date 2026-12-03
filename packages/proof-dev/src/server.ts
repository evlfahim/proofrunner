import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import { runGauntlet } from "./gauntlet.ts";
import type { RunReport } from "proof-core";

export interface DevServerOptions {
  root: string;
  file?: string;
  port?: number;
  host?: string;
  debounceMs?: number;
  onReport?: (report: RunReport) => void;
}

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><title>ProofRunner</title>
<style>
body{font-family:system-ui;max-width:900px;margin:2rem auto;padding:0 1rem;background:#0f1115;color:#e6e6e6}
h1{font-size:1.4rem} .pill{display:inline-block;padding:.1rem .5rem;border-radius:1rem;font-size:.75rem;margin-left:.5rem}
.passed{background:#14532d;color:#bbf7d0}.failed{background:#7f1d1d;color:#fecaca}.locked{background:#3f3f46;color:#d4d4d8}
.node{border:1px solid #26272e;border-radius:.5rem;padding:.75rem;margin:.5rem 0;background:#17181d}
.node.locked{opacity:.55}.err{color:#fca5a5;font-size:.85rem;margin-top:.25rem}
.meta{color:#9ca3af;font-size:.8rem}
</style></head><body>
<h1>ProofRunner <span id="status" class="pill"></span></h1>
<div class="meta" id="meta"></div>
<div id="nodes"></div>
<script>
const es = new EventSource('/events');
es.onmessage = (e) => render(JSON.parse(e.data));
es.onerror = () => { document.getElementById('meta').textContent = 'reconnecting…'; };
function render(r){
  const s = document.getElementById('status');
  s.textContent = r.status; s.className = 'pill ' + r.status;
  document.getElementById('meta').textContent =
    r.graphName + ' — ' + r.summary.passed + '/' + r.summary.total + ' passed, ' +
    r.summary.failed + ' failed, ' + r.summary.locked + ' locked — ' + r.finishedAt;
  const box = document.getElementById('nodes'); box.innerHTML = '';
  for (const n of r.results) {
    const d = document.createElement('div');
    d.className = 'node ' + n.status;
    d.innerHTML = '<strong>' + n.title + '</strong><span class="pill ' + n.status + '">' + n.status + '</span>' +
      '<div class="meta">' + n.id + ' · ' + n.durationMs + 'ms · ' + n.artifacts.length + ' artifacts</div>' +
      (n.error ? '<div class="err">' + n.error + '</div>' : '') +
      (n.lockedReason ? '<div class="err">' + n.lockedReason + '</div>' : '');
    box.appendChild(d);
  }
}
</script></body></html>`;

export function createDevServer(opts: DevServerOptions) {
  const file = opts.file ?? "gauntlet.js";
  const debounceMs = opts.debounceMs ?? 150;
  const clients = new Set<ServerResponse>();
  let watcher: FSWatcher | null = null;
  let timer: NodeJS.Timeout | null = null;
  let running = false;
  let pending = false;
  let lastReport: RunReport | null = null;

  async function rebuild() {
    if (running) { pending = true; return; }
    running = true;
    try {
      const report = await runGauntlet(opts.root, file);
      lastReport = report;
      opts.onReport?.(report);
      const payload = "data: " + JSON.stringify(report) + "\n\n";
      for (const c of clients) c.write(payload);
    } catch (err) {
      const report: RunReport = {
        graphName: "(load error)", startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(),
        status: "failed", results: [], summary: { total: 0, passed: 0, failed: 1, locked: 0 },
        errors: [err instanceof Error ? err.message : String(err)],
      };
      lastReport = report;
      const payload = "data: " + JSON.stringify(report) + "\n\n";
      for (const c of clients) c.write(payload);
    } finally {
      running = false;
      if (pending) { pending = false; void rebuild(); }
    }
  }

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/" || url.pathname === "/index.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(PAGE);
      return;
    }
    if (url.pathname === "/report") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(lastReport ?? { status: "pending" }));
      return;
    }
    if (url.pathname === "/events") {
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      res.write("retry: 1000\n\n");
      if (lastReport) res.write("data: " + JSON.stringify(lastReport) + "\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    res.writeHead(404); res.end("not found");
  });

  function start(): Promise<void> {
    return new Promise((resolve, reject) => {
      server.listen(opts.port ?? 0, opts.host ?? "127.0.0.1", () => {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : (opts.port ?? 0);
        watcher = watch(opts.root, { recursive: true }, (_ev, filename) => {
          if (!filename) return;
          if (filename.includes("node_modules") || filename.includes(".git")) return;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => void rebuild(), debounceMs);
        });
        void rebuild();
        resolve();
      });
      server.on("error", reject);
    });
  }

  function stop(): Promise<void> {
    return new Promise((resolve) => {
      if (timer) clearTimeout(timer);
      watcher?.close();
      for (const c of clients) c.end();
      clients.clear();
      server.close(() => resolve());
    });
  }

  return { server, start, stop, rebuild, getLastReport: () => lastReport };
}

export async function main() {
  const args = process.argv.slice(2);
  const root = args[0] ?? process.cwd();
  const portArg = args.find((a) => a.startsWith("--port="));
  const port = portArg ? Number(portArg.split("=")[1]) : 5173;
  const ds = createDevServer({ root, port });
  await ds.start();
  const addr = ds.server.address();
  const p = typeof addr === "object" && addr ? addr.port : port;
  console.log(`ProofRunner dev server on http://127.0.0.1:${p} (root: ${root})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void main();
}
