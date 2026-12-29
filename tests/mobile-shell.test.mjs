import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const js=await fs.readFile(new URL('../src/mobile-shell.js',import.meta.url),'utf8');
assert.ok(js.includes("if(active===which&&target.classList.contains('mobile-open')){closeSheets();return}"));
assert.ok(js.includes("p.classList.remove('mobile-open')"));
assert.ok(js.includes("b.addEventListener('pointerdown'"));
assert.ok(js.includes("window.radinCloseMobilePanels=closeSheets"));
console.log('Mobile panel tests passed');
