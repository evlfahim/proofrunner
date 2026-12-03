import { writeFile } from "node:fs/promises";
import { runGauntlet, renderHtmlReport } from "proof-dev";
import { render, type Reporter } from "./reporters.ts";

export interface CliOptions {
  root: string;
  file: string;
  reporter: Reporter;
  html?: string;
  help: boolean;
}

export function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = { root: process.cwd(), file: "gauntlet.js", reporter: "console", help: false };
  const positional: string[] = [];
  for (const a of argv) {
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--json") opts.reporter = "json";
    else if (a.startsWith("--reporter=")) {
      const r = a.split("=")[1];
      if (r !== "console" && r !== "json") throw new Error(`unknown reporter "${r}" (expected console|json)`);
      opts.reporter = r;
    } else if (a.startsWith("--file=")) opts.file = a.split("=")[1];
    else if (a.startsWith("--root=")) opts.root = a.split("=")[1];
    else if (a.startsWith("--html=")) opts.html = a.split("=")[1];
    else positional.push(a);
  }
  if (positional[0]) opts.root = positional[0];
  return opts;
}

export const USAGE = `proof-runner — browser-based test runner with proof artifacts

Usage:
  proof-runner run [root] [--file=gauntlet.js] [--reporter=console|json]

Options:
  --json              output JSON report
  --reporter=<name>   console (default) or json
  --file=<name>       gauntlet file (default: gauntlet.js)
  --root=<dir>        gauntlet directory (default: cwd)
  --html=<file>       write a self-contained HTML report to <file>
  -h, --help          show help

Exit codes: 0 if all nodes pass, 1 if any node fails or the gauntlet cannot be loaded, 2 on bad arguments.`;

export async function main(argv: string[]): Promise<number> {
  const args = argv[0] === "run" ? argv.slice(1) : argv;
  let opts: CliOptions;
  try {
    opts = parseArgs(args);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 2;
  }
  if (opts.help) { console.log(USAGE); return 0; }
  try {
    const report = await runGauntlet(opts.root, opts.file);
    if (opts.html) {
      await writeFile(opts.html, renderHtmlReport(report), "utf-8");
      console.log(`HTML report written to ${opts.html}`);
    }
    console.log(render(report, opts.reporter));
    return report.status === "passed" ? 0 : 1;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void main(process.argv.slice(2)).then((code) => process.exit(code));
}
