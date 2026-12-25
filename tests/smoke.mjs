import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const mcpServer = await readFile(new URL('../mcp/server.js', import.meta.url), 'utf8');
const oauthServer = await readFile(new URL('../mcp/oauth.js', import.meta.url), 'utf8');
const edgeMcp = await readFile(new URL('../functions/mcp.js', import.meta.url), 'utf8');
const cloudflareWorker = await readFile(new URL('../cloudflare/worker.js', import.meta.url), 'utf8');

assert.ok(html.includes('radinVFX') && html.includes('SCENE VIEWPORT'), 'fresh mobile-first HTML shell exists');
assert.ok(html.includes('viewport-fit=cover') && html.includes('100dvh') && html.includes('safe-area-inset-bottom'), 'HTML shell accounts for Android viewport and safe areas');
assert.ok(html.includes('ANDROID TOUCH WORKSPACE') && html.includes('@media(max-width:760px)'), 'HTML shell includes phone-first layout');
assert.ok(html.includes('radinvfx-mcp-gateway.radiin1992.workers.dev') && html.includes('/health'), 'new UI retains a real Cloudflare gateway health check');
assert.ok(mcpServer.includes("'/mcp'") && mcpServer.includes('StreamableHTTPServerTransport'), 'Node MCP server and Streamable HTTP transport remain present');
assert.ok(oauthServer.includes('registerOAuthRoutes'), 'MCP OAuth implementation remains present');
assert.ok(edgeMcp.includes('tools/list') && edgeMcp.includes('tools/call'), 'Cloudflare edge MCP tools remain present');
assert.ok(cloudflareWorker.includes('cloudflare-edge') && cloudflareWorker.includes('proxyToPagesMcp'), 'Cloudflare gateway worker remains present');

console.log('radinVFX clean HTML shell and preserved MCP infrastructure smoke tests passed.');
