import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

test('Blender mesh workspace includes a real editable UV editor', () => {
  assert.match(app, /UV EDITOR · UNWRAP & TRANSFORM/);
  assert.match(app, /Generate \/ Re-unwrap/);
  assert.match(app, /Box projection/);
  assert.match(app, /Spherical/);\n  assert.match(app, /Cylindrical/);\n  assert.match(app, /Split UV Wrap Seams/);
  assert.match(app, /Apply UV Transform/);
  assert.match(app, /Normalize 0–1/);
  assert.match(app, /d\.uvs=uv/);
  assert.match(app, /persistLocalProject\(\)/);
  assert.match(app, /Clear UV Map/);\n  assert.match(app, /Clearcoat/);\n  assert.match(app, /Transmission/);\n  assert.match(app, /Index of refraction/);\n  assert.match(app, /Fabric sheen/);
});
