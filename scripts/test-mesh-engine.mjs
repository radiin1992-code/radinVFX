import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
await import(pathToFileURL(resolve("tests/mesh-engine.test.mjs")).href);
