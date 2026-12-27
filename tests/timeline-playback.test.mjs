import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceTimelinePlayback} from '../src/timeline-playback.js';
test('once playback clamps at duration and marks completion',()=>{
 const result=advanceTimelinePlayback(8,5,10,'once');
 assert.equal(result.time,10);assert.equal(result.completed,true);
 assert.deepEqual(result.segments,[{from:8,to:10,reverse:false}]);
});
test('loop playback traverses multiple boundaries and fires time-zero markers',()=>{
 const result=advanceTimelinePlayback(8,25,10,'loop');
 assert.equal(result.time,3);assert.deepEqual(result.boundaries,[0,0,0]);
 assert.deepEqual(result.steps.map(x=>x.type),['segment','boundary','segment','boundary','segment','boundary','segment']);
 assert.deepEqual(result.segments.map(x=>[x.from,x.to]),[[8,10],[0,10],[0,10],[0,3]]);
});
test('ping-pong playback emits correctly directed segments over multiple bounces',()=>{
 const result=advanceTimelinePlayback(8,25,10,'pingpong',1);
 assert.equal(result.time,7);assert.equal(result.direction,-1);
 assert.deepEqual(result.segments.map(x=>[x.from,x.to,x.reverse]),[[8,10,false],[10,0,true],[0,10,false],[10,7,true]]);
});
test('reverse ping-pong starts at lower boundary and moves forward after reflection',()=>{
 const result=advanceTimelinePlayback(0,2,10,'pingpong',-1);
 assert.equal(result.time,2);assert.equal(result.direction,1);
 assert.deepEqual(result.segments,[{from:0,to:2,reverse:false}]);
});
test('loop and ping-pong catch-up are bounded for a stalled frame',()=>{
 const loop=advanceTimelinePlayback(0,10000,10,'loop',1,12);
 const ping=advanceTimelinePlayback(0,10000,10,'pingpong',1,12);
 assert.equal(loop.segments.length,12);assert.equal(loop.dropped,true);
 assert.equal(ping.segments.length,12);assert.equal(ping.dropped,true);
 assert.ok(loop.time>=0&&loop.time<10);assert.ok(ping.time>=0&&ping.time<=10);
});
