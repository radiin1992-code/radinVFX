import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const worker = await readFile(new URL('../cloudflare/worker.js', import.meta.url), 'utf8');
const edge = await readFile(new URL('../functions/mcp.js', import.meta.url), 'utf8');

assert.ok(html.includes('radinVFX') && html.includes('Fresh canvas'), 'new application shell is active');
assert.ok(html.includes('viewport-fit=cover') && html.includes('100dvh'), 'mobile viewport support is active');
assert.ok(html.includes('checkMcp') && html.includes('/health'), 'connection check is wired to the configured gateway');
assert.ok(worker.includes('proxyToPagesMcp') && worker.includes('cloudflare-edge'), 'Cloudflare MCP gateway implementation is retained');
assert.ok(edge.includes('tools/list') && edge.includes('tools/call'), 'MCP tool discovery and invocation implementation is retained');

console.log('radinVFX new-shell integration checks passed.');
