import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { watch, type FSWatcher } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { runGauntlet } from "./gauntlet.ts";
import { PAGE } from "./ui.ts";
import { renderHtmlReport } from "./report.ts";
import type { RunReport } from "proof-core";

export interface DevServerOptions {
  root: string;
  file?: string;
  port?: number;
  host?: string;
  debounceMs?: number;
  pollMs?: number;
  onReport?: (report: RunReport) => void;
}

export function createDevServer(opts: DevServerOptions) {
  const file = opts.file ?? "gauntlet.js";
  const debounceMs = opts.debounceMs ?? 150;
  const pollMs = opts.pollMs ?? 500;
  const clients = new Set<ServerResponse>();
  let watcher: FSWatcher | null = null;
  let pollTimer: NodeJS.Timeout | null = null;
  let lastMtimeMs = 0;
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
    if (url.pathname === "/report.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(lastReport ? renderHtmlReport(lastReport) : "<html><body>pending</body></html>");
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
        try {
          watcher = watch(opts.root, { recursive: true }, (_ev, filename) => {
            if (!filename) return;
            if (filename.includes("node_modules") || filename.includes(".git")) return;
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => void rebuild(), debounceMs);
          });
        } catch {
          watcher = null; // some filesystems (e.g. 9p mounts) don't support recursive watch; polling fallback covers it
        }
        // Polling fallback: fs.watch may not fire on 9p/mounted filesystems.
        const gauntletPath = join(opts.root, file);
        const check = async () => {
          try {
            const st = await stat(gauntletPath);
            if (lastMtimeMs && st.mtimeMs !== lastMtimeMs) {
              if (timer) clearTimeout(timer);
              timer = setTimeout(() => void rebuild(), debounceMs);
            }
            lastMtimeMs = st.mtimeMs;
          } catch { /* file may not exist yet */ }
        };
        void check();
        pollTimer = setInterval(() => void check(), pollMs);
        pollTimer.unref?.();
        void rebuild();
        resolve();
      });
      server.on("error", reject);
    });
  }

  function stop(): Promise<void> {
    return new Promise((resolve) => {
      if (timer) clearTimeout(timer);
      if (pollTimer) clearInterval(pollTimer);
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
