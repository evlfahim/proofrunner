#!/usr/bin/env node
import("../src/cli.ts").then((m) => m.main(process.argv.slice(2))).then((code) => process.exit(code ?? 0)).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
