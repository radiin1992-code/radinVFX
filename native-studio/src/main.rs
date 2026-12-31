mod app;
mod blood;
mod mcp;
mod mesh;
mod scene;
mod viewport;

fn main() -> eframe::Result<()> {
    let options = eframe::NativeOptions {
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("radinVFX Studio")
            .with_inner_size([1180.0, 760.0])
            .with_min_inner_size([360.0, 540.0]),
        ..Default::default()
    };
    eframe::run_native("radinVFX Studio", options, Box::new(|cc| Ok(Box::new(app::RadinApp::new(cc)))))
}
