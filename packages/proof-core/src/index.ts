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
} from "./schema";

import type { ArtifactType, ProofNode } from "./schema";

export function createProofNode(
  id: string,
  title: string,
  prerequisites: string[] = [],
  artifacts: ArtifactType[] = []
): ProofNode {
  return { id, title, prerequisites, artifacts };
}
