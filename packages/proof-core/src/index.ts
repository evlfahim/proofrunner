export const PROOF_CORE_VERSION = "0.1.0";

export interface ProofNode {
  id: string;
  title: string;
  prerequisites: string[];
}

export function createProofNode(id: string, title: string, prerequisites: string[] = []): ProofNode {
  return { id, title, prerequisites };
}
