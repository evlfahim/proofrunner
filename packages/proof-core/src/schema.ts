export const ARTIFACT_TYPES = ["assertion", "screenshot", "trace", "dom-snapshot", "console-trace"] as const;
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

export interface ProofNode {
  id: string;
  title: string;
  prerequisites: string[];
  artifacts: ArtifactType[];
}

export interface ProofGraph {
  name: string;
  nodes: ProofNode[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function isArtifactType(value: unknown): value is ArtifactType {
  return typeof value === "string" && (ARTIFACT_TYPES as readonly string[]).includes(value);
}

export function validateProofGraph(graph: unknown): ValidationResult {
  const errors: string[] = [];
  if (typeof graph !== "object" || graph === null || Array.isArray(graph)) {
    return { valid: false, errors: ["graph must be an object"] };
  }
  const g = graph as Record<string, unknown>;
  if (typeof g.name !== "string" || g.name.trim() === "") errors.push("graph.name must be a non-empty string");
  if (!Array.isArray(g.nodes)) {
    errors.push("graph.nodes must be an array");
    return { valid: false, errors };
  }
  const ids = new Set<string>();
  for (const [i, raw] of g.nodes.entries()) {
    const label = `nodes[${i}]`;
    if (typeof raw !== "object" || raw === null) { errors.push(`${label} must be an object`); continue; }
    const n = raw as Record<string, unknown>;
    if (typeof n.id !== "string" || n.id.trim() === "") errors.push(`${label}.id must be a non-empty string`);
    else if (ids.has(n.id)) errors.push(`duplicate node id "${n.id}"`);
    else ids.add(n.id);
    if (typeof n.title !== "string" || n.title.trim() === "") errors.push(`${label}.title must be a non-empty string`);
    if (!Array.isArray(n.prerequisites) || n.prerequisites.some((p) => typeof p !== "string")) {
      errors.push(`${label}.prerequisites must be an array of strings`);
    }
    if (!Array.isArray(n.artifacts) || n.artifacts.some((a) => !isArtifactType(a))) {
      errors.push(`${label}.artifacts must be an array of valid artifact types`);
    }
  }
  for (const raw of g.nodes as Array<Record<string, unknown>>) {
    if (typeof raw !== "object" || raw === null) continue;
    const id = typeof raw.id === "string" ? raw.id : "?";
    if (Array.isArray(raw.prerequisites)) {
      for (const p of raw.prerequisites) {
        if (typeof p === "string" && !ids.has(p)) errors.push(`node "${id}" has unknown prerequisite "${p}"`);
        if (p === id) errors.push(`node "${id}" lists itself as a prerequisite`);
      }
    }
  }
  // cycle detection
  const prereqMap = new Map<string, string[]>();
  for (const raw of g.nodes as Array<Record<string, unknown>>) {
    if (typeof raw !== "object" || raw === null) continue;
    if (typeof raw.id === "string" && Array.isArray(raw.prerequisites)) {
      prereqMap.set(raw.id, raw.prerequisites.filter((p): p is string => typeof p === "string"));
    }
  }
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  const visit = (id: string, stack: string[]): boolean => {
    const c = color.get(id) ?? WHITE;
    if (c === BLACK) return true;
    if (c === GRAY) { errors.push(`cycle detected: ${[...stack, id].join(" -> ")}`); return false; }
    color.set(id, GRAY);
    for (const p of prereqMap.get(id) ?? []) {
      if (!prereqMap.has(p)) continue;
      if (!visit(p, [...stack, id])) return false;
    }
    color.set(id, BLACK);
    return true;
  };
  for (const id of prereqMap.keys()) {
    if ((color.get(id) ?? WHITE) === WHITE) visit(id, []);
  }
  return { valid: errors.length === 0, errors };
}

export function createProofGraph(name: string, nodes: ProofNode[]): ProofGraph {
  return { name, nodes };
}
