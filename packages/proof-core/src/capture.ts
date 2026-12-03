import type { TestContext } from "./runner.ts";

export interface AssertionEntry {
  message: string;
  expected?: unknown;
  actual?: unknown;
  passed: boolean;
  at: string;
}

export interface ConsoleEntry {
  level: "log" | "info" | "warn" | "error";
  args: string[];
  at: string;
}

export interface DomSnapshot {
  title?: string;
  url?: string;
  html?: string;
  note?: string;
  capturedAt: string;
}

function serialize(value: unknown): string {
  if (typeof value === "string") return value;
  try { return JSON.stringify(value); } catch { return String(value); }
}

/** Record an assertion artifact; throws if the condition is false. */
export function assert(
  ctx: TestContext,
  condition: boolean,
  message: string,
  opts?: { expected?: unknown; actual?: unknown }
): void {
  const entry: AssertionEntry = {
    message,
    expected: opts?.expected,
    actual: opts?.actual,
    passed: condition,
    at: new Date().toISOString(),
  };
  ctx.recordArtifact("assertion", entry);
  if (!condition) throw new Error(message);
}

/** Record a screenshot artifact (data URL or descriptor). */
export function recordScreenshot(ctx: TestContext, data: string, note?: string): void {
  ctx.recordArtifact("screenshot", { data, note, capturedAt: new Date().toISOString() });
}

/** Record a DOM snapshot artifact. In non-DOM environments records a note. */
export function captureDomSnapshot(ctx: TestContext): void {
  const capturedAt = new Date().toISOString();
  if (typeof document !== "undefined" && document.documentElement) {
    const html = document.documentElement.outerHTML;
    ctx.recordArtifact("dom-snapshot", {
      title: document.title,
      url: typeof location !== "undefined" ? location.href : undefined,
      html: html.length > 10000 ? html.slice(0, 10000) + "…[truncated]" : html,
      capturedAt,
    } satisfies DomSnapshot);
  } else {
    ctx.recordArtifact("dom-snapshot", { note: "no DOM available", capturedAt } satisfies DomSnapshot);
  }
}

type ConsoleLevel = "log" | "info" | "warn" | "error";

function patchConsole(entries: ConsoleEntry[]): Array<() => void> {
  const restore: Array<() => void> = [];
  const levels: ConsoleLevel[] = ["log", "info", "warn", "error"];
  for (const level of levels) {
    const orig = console[level];
    console[level] = (...args: unknown[]) => {
      entries.push({ level, args: args.map(serialize), at: new Date().toISOString() });
      orig.apply(console, args);
    };
    restore.push(() => { console[level] = orig; });
  }
  return restore;
}

/** Run fn while capturing console output as a console-trace artifact. */
export async function captureConsole(ctx: TestContext, fn: () => Promise<void> | void): Promise<void> {
  const entries: ConsoleEntry[] = [];
  const restore = patchConsole(entries);
  try {
    await fn();
  } finally {
    for (const r of restore.reverse()) r();
  }
  ctx.recordArtifact("console-trace", { entries, capturedAt: new Date().toISOString() });
}

/**
 * Wrap a test function: captures console output and a DOM snapshot automatically.
 * Assertions should still be recorded explicitly via assert().
 */
export function testWithCapture(
  fn: (ctx: TestContext) => Promise<void> | void
): (ctx: TestContext) => Promise<void> {
  return async (ctx: TestContext) => {
    const entries: ConsoleEntry[] = [];
    const restore = patchConsole(entries);
    try {
      await fn(ctx);
    } finally {
      for (const r of restore.reverse()) r();
    }
    if (entries.length > 0) {
      ctx.recordArtifact("console-trace", { entries, capturedAt: new Date().toISOString() });
    }
    captureDomSnapshot(ctx);
  };
}

/** Record a trace artifact (ordered steps/events). */
export function recordTrace(ctx: TestContext, steps: string[]): void {
  ctx.recordArtifact("trace", { steps, capturedAt: new Date().toISOString() });
}
