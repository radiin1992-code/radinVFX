mod app;
mod audio;
mod particles;
mod rig;
mod timeline;
mod blood;
mod mcp;
mod mesh;
mod scene;
mod viewport;
mod world;

#[cfg(not(target_os = "android"))]
pub fn run() -> eframe::Result<()> {
    let options = eframe::NativeOptions {
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("radinVFX Studio")
            .with_inner_size([1180.0, 760.0])
            .with_min_inner_size([360.0, 540.0]),
        ..Default::default()
    };
    eframe::run_native(
        "radinVFX Studio",
        options,
        Box::new(|cc| Ok(Box::new(app::RadinApp::new(cc)))),
    )
}

#[cfg(target_os = "android")]
#[no_mangle]
fn android_main(app: winit::platform::android::activity::AndroidApp) {
    let options = eframe::NativeOptions {
        android_app: Some(app),
        ..Default::default()
    };
    eframe::run_native(
        "radinVFX Studio",
        options,
        Box::new(|cc| Ok(Box::new(app::RadinApp::new(cc)))),
    )
    .expect("radinVFX native Android activity failed");
}
