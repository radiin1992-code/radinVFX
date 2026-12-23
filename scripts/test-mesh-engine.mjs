import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
execFileSync("npx",["--yes","esbuild@0.25.5","src/mesh-engine.ts","--bundle","--format=esm","--outfile=.tmp-mesh-engine.mjs"],{stdio:"inherit"});
try { await import(pathToFileURL(resolve("tests/mesh-engine.test.mjs")).href); }
finally { execFileSync("node",["-e","require('fs').rmSync('.tmp-mesh-engine.mjs',{force:true})"]); }
