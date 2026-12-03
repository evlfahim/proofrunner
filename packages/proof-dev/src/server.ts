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

export const DEV_USAGE = `proof-dev — ProofRunner dev server

Usage:
  proof-dev [root] [--file=gauntlet.js] [--port=5173] [--host=127.0.0.1]

Options:
  --file=<name>   gauntlet file (default: gauntlet.js)
  --root=<dir>    gauntlet directory (default: cwd)
  --port=<n>      port (default: 5173)
  --host=<host>   host (default: 127.0.0.1)
  -h, --help      show help

Exit codes: 0 on success, 2 on bad arguments.`;

export function parseDevArgs(argv: string[]): { root: string; file: string; port: number; host: string; help: boolean } {
  const opts = { root: process.cwd(), file: "gauntlet.js", port: 5173, host: "127.0.0.1", help: false };
  const positional: string[] = [];
  for (const a of argv) {
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a.startsWith("--file=")) opts.file = a.split("=")[1];
    else if (a.startsWith("--root=")) opts.root = a.split("=")[1];
    else if (a.startsWith("--port=")) {
      const n = Number(a.split("=")[1]);
      if (!Number.isInteger(n) || n < 0 || n > 65535) throw new Error(`invalid port "${a.split("=")[1]}"`);
      opts.port = n;
    } else if (a.startsWith("--host=")) opts.host = a.split("=")[1];
    else positional.push(a);
  }
  if (positional[0]) opts.root = positional[0];
  return opts;
}

export async function main(argv: string[] = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseDevArgs(argv);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    console.error("Run with --help for usage.");
    process.exit(2);
  }
  if (opts.help) { console.log(DEV_USAGE); return; }
  const ds = createDevServer({ root: opts.root, file: opts.file, port: opts.port, host: opts.host });
  await ds.start();
  const addr = ds.server.address();
  const p = typeof addr === "object" && addr ? addr.port : opts.port;
  console.log(`ProofRunner dev server on http://${opts.host}:${p} (root: ${opts.root}, file: ${opts.file})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void main();
}
