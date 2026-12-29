import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const mobile=fs.readFileSync(new URL('../src/mobile-shell.js',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const shell=fs.readFileSync(new URL('../templates/editor-shell.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../styles/mobile-shell.css',import.meta.url),'utf8');

test('rotation quiet period blocks accidental navigation taps after orientation changes',()=>{
 assert.match(mobile,/rotationQuietUntil=0/);
 assert.match(mobile,/nav\.addEventListener\('pointerdown'/);
 assert.match(mobile,/Date\.now\(\)<rotationQuietUntil/);
 assert.match(mobile,/rotationQuietUntil=Date\.now\(\)\+1250/);
 assert.match(mobile,/requestAnimationFrame\(settle\)/);
 assert.match(mobile,/window\.addEventListener\('orientationchange'/);
});

test('panel and dock close controls close on touch pointerdown and click',()=>{
 assert.match(mobile,/className='rv-panel-close'/);
 assert.match(mobile,/className='rv-dock-close'/);
 assert.match(mobile,/addEventListener\('pointerdown',e=>\{e\.preventDefault\(\);e\.stopPropagation\(\);closeSheets\(\)\}/);
 assert.match(mobile,/dock\.inert=true/);
 assert.match(mobile,/dock\.inert=false/);
});

test('new project dialog has a dedicated accessible close button and Escape handling',()=>{
 assert.match(shell,/id="closeNewProject"/);
 assert.match(shell,/aria-label="Close new project dialog"/);
 assert.match(app,/querySelector\('#closeNewProject'\)/);
 assert.match(app,/newProjectModal\?\.addEventListener\('keydown'/);
 assert.match(css,/\.rv-project-close/);
});

test('rotation lock temporarily disables mobile navigation hit targets',()=>{
 assert.match(css,/body\.radin-rotation-lock \.mobile\{pointer-events:none!important\}/);
});
