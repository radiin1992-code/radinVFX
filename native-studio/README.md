# radinVFX Native Studio

This directory begins the native Rust application track, separately from the legacy browser editor.

- UI: eframe/egui native application; Android target uses eframe native-activity. No HTML/CSS/JavaScript/WebView UI is used by this target.
- Scene: one Rust scene graph is shared by the UI and AI command handlers.
- Create workspace: Geometry, Modeling, Rig, Material, VFX, SFX, Animation, Environment.
- Blood: embeds the repository's blood-engine/root.blood source and provides CPU SDF preview functions. The Blood compiler/runtime is not yet linked.
- MCP: mcp::dispatch is an in-process command surface. A network MCP transport and full schemas are still pending.

Desktop build: cargo run --manifest-path native-studio/Cargo.toml

Android packaging, renderer integration, persistence, full MCP transport, import/export, and real-device validation are not complete yet. The legacy HTML editor remains during migration and is not represented as the native product.
