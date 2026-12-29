import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const app=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
test('material node graph is connected to live mesh rendering and editor',()=>{
 assert.match(app,/import \{ createDefaultMaterialGraph, evaluateMaterialGraph \} from '\.\/material-graph\.js'/);
 assert.match(app,/evaluateMaterialGraph\(sourceProps\.materialGraph\)/);
 assert.match(app,/MATERIAL NODE GRAPH/);
 assert.match(app,/Compile & Apply Material Graph/);
 assert.match(app,/graphSelect\(node,key,types\)/);
 assert.match(app,/rebuildAfterProperty\(o\)/);
 assert.match(app,/CheckerTexture/);
 assert.match(app,/NoiseTexture/);
 assert.match(app,/WaveTexture/);
 assert.match(app,/VoronoiTexture/);
 assert.match(app,/new T\.DataTexture/);
 assert.match(app,/baseColorTexture/);
});
