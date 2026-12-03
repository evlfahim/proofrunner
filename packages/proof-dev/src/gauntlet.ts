import { run, type ProofGraph, type RunReport, type TestFn } from "proof-core";

export interface Gauntlet {
  graph: ProofGraph;
  tests: Record<string, TestFn>;
}

export async function loadGauntlet(root: string, file = "gauntlet.js"): Promise<Gauntlet> {
  const { pathToFileURL } = await import("node:url");
  const { join } = await import("node:path");
  const { existsSync } = await import("node:fs");
  const full = join(root, file);
  if (!existsSync(full)) throw new Error(`gauntlet file not found: ${full}`);
  const url = pathToFileURL(full).href;
  let mod: any;
  try {
    mod = await import(url + "?t=" + Date.now());
  } catch (err) {
    throw new Error(`failed to load gauntlet file "${full}": ${err instanceof Error ? err.message : String(err)}`);
  }
  const g = (mod.default ?? mod.gauntlet ?? mod) as Gauntlet;
  if (!g || typeof g !== "object" || !g.graph || !g.tests) {
    throw new Error(`gauntlet file "${file}" must export { graph, tests } (default or named export)`);
  }
  return g;
}

export async function runGauntlet(root: string, file = "gauntlet.js"): Promise<RunReport> {
  const g = await loadGauntlet(root, file);
  return run(g.graph, { tests: g.tests });
}
