import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultMaterialGraph,evaluateMaterialGraph} from '../src/material-graph.js';

test('default material graph evaluates physically based surface values',()=>{
 const graph=createDefaultMaterialGraph(),result=evaluateMaterialGraph(graph);
 assert.equal(result.baseColor,'#9b83e8');assert.equal(result.roughness,.48);assert.equal(result.metalness,.1);
});
test('material graph resolves linked nodes and clamps shader inputs',()=>{
 const graph=createDefaultMaterialGraph();graph.nodes.find(n=>n.id==='rough').value=1.7;graph.nodes.find(n=>n.id==='metal').value=-2;
 const result=evaluateMaterialGraph(graph);assert.equal(result.roughness,1);assert.equal(result.metalness,0);
});
test('material graph supports mix and multiply nodes',()=>{
 const graph={output:'out',nodes:[
  {id:'red',type:'RGB',value:'#ff0000'},{id:'blue',type:'RGB',value:'#0000ff'},
  {id:'mix',type:'Mix',inputs:{a:{node:'red'},b:{node:'blue'},factor:.5}},
  {id:'rough',type:'Value',value:.2},{id:'metal',type:'Value',value:.4},
  {id:'mul',type:'Multiply',inputs:{a:{node:'rough'},b:2}},
  {id:'shader',type:'Principled',inputs:{baseColor:{node:'mix'},roughness:{node:'mul'},metalness:{node:'metal'}}},
  {id:'out',type:'Output',inputs:{surface:{node:'shader'}}}
 ]};
 const result=evaluateMaterialGraph(graph);assert.equal(result.baseColor,'#800080');assert.equal(result.roughness,.4);
});
test('material graph rejects cycles, missing links and invalid outputs',()=>{
 const base=createDefaultMaterialGraph();base.nodes.find(n=>n.id==='shader').inputs.baseColor={node:'shader'};
 assert.throws(()=>evaluateMaterialGraph(base),/cycle/i);
 const missing=createDefaultMaterialGraph();missing.nodes.find(n=>n.id==='shader').inputs.baseColor={node:'absent'};
 assert.throws(()=>evaluateMaterialGraph(missing),/missing node/i);
 assert.throws(()=>evaluateMaterialGraph({...base,output:'absent'}),/Output node/i);
});
