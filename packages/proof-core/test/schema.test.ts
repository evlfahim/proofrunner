import { describe, it, expect } from "vitest";
import { validateProofGraph, createProofGraph, createProofNode, ARTIFACT_TYPES } from "../src/index";

describe("proof graph schema", () => {
  it("accepts a valid graph", () => {
    const g = createProofGraph("gauntlet", [
      createProofNode("a", "Assertion", [], ["assertion"]),
      createProofNode("b", "Screenshot", ["a"], ["screenshot"]),
    ]);
    expect(validateProofGraph(g)).toEqual({ valid: true, errors: [] });
  });

  it("rejects non-object graph", () => {
    expect(validateProofGraph(null).valid).toBe(false);
    expect(validateProofGraph([]).valid).toBe(false);
  });

  it("rejects missing name and nodes", () => {
    const r = validateProofGraph({ nodes: [] });
    expect(r.valid).toBe(false);
    expect(r.errors.join(" ")).toMatch(/name/);
  });

  it("rejects duplicate ids", () => {
    const r = validateProofGraph({ name: "g", nodes: [
      { id: "a", title: "x", prerequisites: [], artifacts: [] },
      { id: "a", title: "y", prerequisites: [], artifacts: [] },
    ]});
    expect(r.errors.join(" ")).toMatch(/duplicate/);
  });

  it("rejects unknown prerequisites", () => {
    const r = validateProofGraph({ name: "g", nodes: [
      { id: "a", title: "x", prerequisites: ["nope"], artifacts: [] },
    ]});
    expect(r.errors.join(" ")).toMatch(/unknown prerequisite/);
  });

  it("rejects self-prerequisite", () => {
    const r = validateProofGraph({ name: "g", nodes: [
      { id: "a", title: "x", prerequisites: ["a"], artifacts: [] },
    ]});
    expect(r.errors.join(" ")).toMatch(/itself/);
  });

  it("rejects cycles", () => {
    const r = validateProofGraph({ name: "g", nodes: [
      { id: "a", title: "x", prerequisites: ["b"], artifacts: [] },
      { id: "b", title: "y", prerequisites: ["a"], artifacts: [] },
    ]});
    expect(r.errors.join(" ")).toMatch(/cycle/);
  });

  it("rejects invalid artifact types", () => {
    const r = validateProofGraph({ name: "g", nodes: [
      { id: "a", title: "x", prerequisites: [], artifacts: ["bogus"] },
    ]});
    expect(r.valid).toBe(false);
  });

  it("exposes all artifact types", () => {
    expect(ARTIFACT_TYPES).toContain("assertion");
    expect(ARTIFACT_TYPES).toContain("trace");
  });
});
