import assert from 'node:assert/strict';
import { nestRobloxInstances } from '../src/export/roblox/roblox-hierarchy.js';

const item = (name, ref) => '<Item class="Part" referent="' + ref +
  '"><Properties><string name="Name">' + name + '</string></Properties></Item>';

const nested = nestRobloxInstances([
  { id: 'car', name: 'Car', xml: item('Car', 'CAR') },
  { id: 'body', parentId: 'car', name: 'Body', xml: item('Body', 'BODY') },
  { id: 'door', parentId: 'body', name: 'Body/Door', xml: item('Body/Door', 'DOOR') },
  { id: 'wheel', name: 'Car/Wheels/Front Left', xml: item('Car/Wheels/Front Left', 'WHEEL') }
]);

assert.equal(nested.objectCount, 4);
assert.equal(nested.groupCount, 3);
assert.match(nested.xml, /referent="CAR"[\s\S]*referent="BODY"[\s\S]*referent="DOOR"/);
assert.match(nested.xml, /<Item class="Model" referent="RBX_RADINVFX_GROUP_\d+">[\s\S]*<string name="Name">Car<\/string>/);
assert.match(nested.xml, /<string name="Name">Front Left<\/string>/);
assert.doesNotMatch(nested.xml, /Car\/Wheels|Body\/Door/);
assert.deepEqual(nested.warnings, []);

const orphan = nestRobloxInstances([
  { id: 'child', parentId: 'missing', name: 'Loose/Child', xml: item('Loose/Child', 'CHILD') }
]);
assert.equal(orphan.warnings.length, 1);
assert.match(orphan.xml, /<string name="Name">Child<\/string>/);

assert.throws(() => nestRobloxInstances([
  { id: 'a', parentId: 'b', name: 'A', xml: item('A', 'A') },
  { id: 'b', parentId: 'a', name: 'B', xml: item('B', 'B') }
]), /parent cycle/);
assert.throws(() => nestRobloxInstances([{ id: 'a', name: 'A', xml: '' }]), /needs an ID and XML/);
console.log('Roblox hierarchy export tests passed.');
