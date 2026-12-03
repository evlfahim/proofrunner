import { createProofGraph, createProofNode } from "proof-core";
const graph = createProofGraph("sample", [
  createProofNode("a", "Assertion", [], ["assertion"]),
  createProofNode("b", "Trace", ["a"], ["trace"]),
]);
const tests = {
  a: (ctx) => ctx.recordArtifact("assertion", { ok: true }),
  b: (ctx) => ctx.recordArtifact("trace", { steps: ["x"] }),
};
export default { graph, tests };
