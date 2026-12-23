import {execFileSync} from "node:child_process";import {pathToFileURL} from "node:url";import {resolve} from "node:path";
execFileSync("npx",["--yes","esbuild@0.25.5","src/editor-core.ts","--bundle","--format=esm","--outfile=.tmp-editor-core.mjs"],{stdio:"inherit"});
try{await import(pathToFileURL(resolve("tests/editor-core.test.mjs")).href)}finally{execFileSync("node",["-e","require('fs').rmSync('.tmp-editor-core.mjs',{force:true})"])}
