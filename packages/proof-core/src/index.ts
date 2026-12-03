export const PROOF_CORE_VERSION = "0.1.0";

export {
  ARTIFACT_TYPES,
  isArtifactType,
  validateProofGraph,
  createProofGraph,
  type ArtifactType,
  type ProofNode,
  type ProofGraph,
  type ValidationResult,
} from "./schema.ts";

import type { ArtifactType, ProofNode } from "./schema.ts";

export function createProofNode(
  id: string,
  title: string,
  prerequisites: string[] = [],
  artifacts: ArtifactType[] = []
): ProofNode {
  return { id, title, prerequisites, artifacts };
}

export {
  assert,
  captureConsole,
  captureDomSnapshot,
  recordScreenshot,
  recordTrace,
  testWithCapture,
  type AssertionEntry,
  type ConsoleEntry,
  type DomSnapshot,
} from "./capture.ts";

export {
  run,
  topologicalOrder,
  type ArtifactRecord,
  type NodeStatus,
  type NodeResult,
  type RunReport,
  type RunOptions,
  type TestContext,
  type TestFn,
} from "./runner.ts";
