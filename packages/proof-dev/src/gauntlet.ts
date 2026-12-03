import { run, type ProofGraph, type RunReport, type TestFn } from "proof-core";

export interface Gauntlet {
  graph: ProofGraph;
  tests: Record<string, TestFn>;
}

export async function loadGauntlet(root: string, file = "gauntlet.js"): Promise<Gauntlet> {
  const { pathToFileURL } = await import("node:url");
  const { join } = await import("node:path");
  const url = pathToFileURL(join(root, file)).href;
  const mod = await import(url + "?t=" + Date.now());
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
