import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

// Rust/WASM validation must run against the revision that triggered CI.
// A hard-coded main checkout can make a broken PR appear green.
assert.match(
  workflow,
  /ref:\s*\$\{\{\s*github\.event\.pull_request\.head\.sha\s*\|\|\s*github\.sha\s*\}\}/,
  'rust-core must check out the PR head (or triggering push SHA)'
);
assert.doesNotMatch(
  workflow,
  /rust-core:[\s\S]*?ref:\s*main/,
  'rust-core must never silently test main for a pull request'
);
assert.match(
  workflow,
  /npm audit --audit-level=high/,
  'CI must fail when high-severity dependency advisories are present'
);


assert.match(workflow,/group:\s*radinvfx-\$\{\{\s*github\.run_id\s*\}\}/,'each revision gets an isolated CI concurrency group so stalled runs cannot block current validation');
for (const job of ['smoke','python-engine','rust-core']) {
  assert.match(workflow,new RegExp(job+':\\s*\\n\\s+timeout-minutes: 15'),job+' must have a bounded runtime');
}

console.log('CI workflow revision-target and dependency-audit checks passed.');
