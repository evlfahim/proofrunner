import { describe, it, expect } from "vitest";
import { PROOF_CORE_VERSION, createProofNode } from "../src/index";

describe("proof-core", () => {
  it("exposes a version", () => {
    expect(PROOF_CORE_VERSION).toBe("0.1.0");
  });

  it("creates a proof node", () => {
    const node = createProofNode("a", "Assertion", ["b"]);
    expect(node.id).toBe("a");
    expect(node.prerequisites).toEqual(["b"]);
  });
});
