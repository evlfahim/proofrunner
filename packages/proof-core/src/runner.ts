import type { ArtifactType, ProofGraph, ProofNode } from "./schema.ts";
import { validateProofGraph } from "./schema.ts";

export interface ArtifactRecord {
  type: ArtifactType;
  data: unknown;
  capturedAt: string;
}

export type NodeStatus = "passed" | "failed" | "locked";

export interface NodeResult {
  id: string;
  title: string;
  prerequisites: string[];
  status: NodeStatus;
  error?: string;
  durationMs: number;
  artifacts: ArtifactRecord[];
  lockedReason?: string;
}

export interface RunReport {
  graphName: string;
  startedAt: string;
  finishedAt: string;
  status: "passed" | "failed" | "invalid";
  results: NodeResult[];
  summary: { total: number; passed: number; failed: number; locked: number };
  errors: string[];
}

export interface TestContext {
  node: ProofNode;
  artifacts: ArtifactRecord[];
  recordArtifact: (type: ArtifactType, data: unknown) => void;
}

export type TestFn = (ctx: TestContext) => Promise<void> | void;

export interface RunOptions {
  tests: Record<string, TestFn>;
  now?: () => number;
}

export function topologicalOrder(graph: ProofGraph): string[] {
  const ids = graph.nodes.map((n) => n.id);
  const indegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const n of graph.nodes) {
    indegree.set(n.id, n.prerequisites.length);
    for (const p of n.prerequisites) {
      if (!dependents.has(p)) dependents.set(p, []);
      dependents.get(p)!.push(n.id);
    }
  }
  const queue = ids.filter((id) => (indegree.get(id) ?? 0) === 0);
  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const dep of dependents.get(id) ?? []) {
      const d = (indegree.get(dep) ?? 1) - 1;
      indegree.set(dep, d);
      if (d === 0) queue.push(dep);
    }
  }
  return order;
}

export async function run(graph: ProofGraph, options: RunOptions): Promise<RunReport> {
  const startedAt = new Date().toISOString();
  const now = options.now ?? Date.now;
  const validation = validateProofGraph(graph);
  if (!validation.valid) {
    return {
      graphName: typeof graph?.name === "string" ? graph.name : "",
      startedAt,
      finishedAt: new Date().toISOString(),
      status: "invalid",
      results: [],
      summary: { total: 0, passed: 0, failed: 0, locked: 0 },
      errors: validation.errors,
    };
  }

  const order = topologicalOrder(graph);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const results = new Map<string, NodeResult>();

  for (const id of order) {
    const node = byId.get(id)!;
    const t0 = now();
    const prereqResults = node.prerequisites.map((p) => results.get(p));
    const failedPrereq = prereqResults.find((r) => !r || r.status !== "passed");
    if (failedPrereq) {
      results.set(id, {
        id, title: node.title, prerequisites: [...node.prerequisites], status: "locked", durationMs: 0, artifacts: [],
        lockedReason: failedPrereq.status === "failed"
          ? `prerequisite "${failedPrereq.id}" failed`
          : `prerequisite "${failedPrereq.id}" locked`,
      });
      continue;
    }
    const test = options.tests[id];
    if (!test) {
      results.set(id, {
        id, title: node.title, prerequisites: [...node.prerequisites], status: "failed", durationMs: 0, artifacts: [],
        error: `no test registered for node "${id}"`,
      });
      continue;
    }
    const artifacts: ArtifactRecord[] = [];
    const ctx: TestContext = {
      node,
      artifacts,
      recordArtifact: (type, data) => {
        artifacts.push({ type, data, capturedAt: new Date().toISOString() });
      },
    };
    try {
      await test(ctx);
      const missing = node.artifacts.filter((t) => !artifacts.some((a) => a.type === t));
      if (missing.length > 0) {
        results.set(id, {
          id, title: node.title, prerequisites: [...node.prerequisites], status: "failed", durationMs: now() - t0, artifacts,
          error: `missing required artifacts: ${missing.join(", ")}`,
        });
      } else {
        results.set(id, { id, title: node.title, prerequisites: [...node.prerequisites], status: "passed", durationMs: now() - t0, artifacts });
      }
    } catch (err) {
      results.set(id, {
        id, title: node.title, prerequisites: [...node.prerequisites], status: "failed", durationMs: now() - t0, artifacts,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const ordered = order.map((id) => results.get(id)!).filter(Boolean);
  const passed = ordered.filter((r) => r.status === "passed").length;
  const failed = ordered.filter((r) => r.status === "failed").length;
  const locked = ordered.filter((r) => r.status === "locked").length;
  return {
    graphName: graph.name,
    startedAt,
    finishedAt: new Date().toISOString(),
    status: failed > 0 ? "failed" : "passed",
    results: ordered,
    summary: { total: ordered.length, passed, failed, locked },
    errors: [],
  };
}
