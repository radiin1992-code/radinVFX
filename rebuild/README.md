# radinVFX — clean rebuild

This directory is the clean implementation track. The existing application on `main` is preserved; all rebuild work happens on `rebuild/mobile-first-foundation` until the new app passes its acceptance tests.

## Product contract

- Android-first, portrait and landscape, touch-first interaction, safe-area aware.
- The deliverable is one self-contained `radinVFX.html` file for HTML to APK Builder.
- Source code may be modular and multi-language in GitHub. The build must inline local CSS, JavaScript/TypeScript output, and the compiled Rust/WASM module into that one HTML artifact.
- Cloudflare is the production edge and MCP platform. Secrets stay in Worker secrets or D1; never embed credentials in the HTML.
- The MCP endpoint must implement Streamable HTTP correctly, expose a versioned tool schema, validate every mutation, and support OAuth or scoped project tokens.
- RBXM export must create actual Roblox binary model bytes with a serializer, decode the bytes again, and pass automated fixture tests. A renamed XML file is never accepted as RBXM.
- Features are not marked complete until there is an automated test or a documented device-level acceptance test.

## Language responsibilities

| Technology | Responsibility |
| --- | --- |
| HTML | Single-file app shell and final artifact |
| CSS | Responsive, touch-first UI and accessibility |
| TypeScript | Typed scene model, effect graph, validation and command layer |
| JavaScript | Three.js/WebGL viewport, touch controls, persistence and UI runtime |
| Rust → WASM | Deterministic simulation kernels and binary RBXM serialization |
| Python | Optional cloud-side baking/analysis jobs; never required for basic editor startup |
| Luau | Roblox-facing examples/contracts and Studio-side compatibility tests |
| WGSL | Experimental shader source; WebGL fallback remains mandatory for Android WebViews |
| Cloudflare Workers + D1/R2 | MCP, auth, project metadata, versioning and durable file storage |
| GitHub Actions | Build, test, package and verify the single HTML artifact |

Only languages that serve a concrete runtime or build responsibility are included. No placeholder language folders or decorative integrations.

## Rebuild layout

- `rebuild/src/model/`: typed scene and graph contracts.
- `rebuild/src/runtime/`: browser editor and renderer adapters.
- `rebuild/src/ui/`: mobile shell, panels, dialogs and touch navigation.
- `rebuild/src/export/`: RBXMX staging and Rust/WASM RBXM adapter.
- `rebuild/src/cloud/`: Worker API client and MCP connection UI.
- `rebuild/cloudflare/`: Worker and D1 migrations.
- `rebuild/rust/`: Rust/WASM kernels and RBXM serializer.
- `rebuild/python/`: optional remote bake/analysis service.
- `rebuild/tests/`: graph, serializer, MCP contract and packaging tests.
- `rebuild/dist/radinVFX.html`: generated single-file artifact; generated output is not edited by hand.

## Milestones

1. **Foundation:** typed scene/graph contracts, deterministic validation, mobile shell, CI gates.
2. **Viewport:** WebGL renderer, touch orbit/pan/zoom, selection and transform handles.
3. **VFX authoring:** emitters, modifiers, curves, beams/trails, lights, timeline and preview.
4. **Cloudflare MCP:** initialize/tools/list/tools/call protocol tests, auth, scene sync, versioning and health diagnostics.
5. **RBXM:** native serializer adapter, fixture round-trips, unsupported-property warnings and export tests.
6. **Single-file packaging:** inline CSS/JS/WASM, verify no local runtime asset requests, validate HTML and test Android WebView constraints.
7. **Device acceptance:** test on Android phone in portrait and landscape, touch controls, memory/performance, offline-safe editor startup and online cloud actions.

## Current audit notes

The previous implementation is not assumed to be correct merely because its README describes a feature. Its Cloudflare Worker currently proxies MCP to a Pages origin and OAuth routes to a Render origin, while D1 stores access-token hashes. The deployed Worker architecture was inspected and the existing deployment is retained until protocol and live endpoint tests prove the replacement is ready. The old application and main branch are not deleted.

## Release gate

A release candidate is acceptable only when:
- the final artifact is exactly one HTML file;
- the app opens in Android WebView without requiring a local server;
- the core editor and viewport work with touch;
- MCP initialize, tools/list and representative tools/call requests pass against the deployed Worker;
- RBXM output round-trips through the Rust serializer and is recognized as binary RBXM;
- CI reports green for TypeScript, JavaScript, Rust, Python (when enabled), Worker protocol and packaging tests;
- limitations are shown honestly in the UI.
