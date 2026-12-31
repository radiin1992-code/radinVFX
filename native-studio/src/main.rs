#[cfg(not(target_os = "android"))]
fn main() -> eframe::Result<()> {
    radinvfx_native::run()
}

#[cfg(target_os = "android")]
fn main() {}
