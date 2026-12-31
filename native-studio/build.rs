use std::env;
fn main() {
    println!("cargo:rustc-check-cfg=cfg(radinvfx_blood_native)");
    if env::var_os("RADINVFX_BLOOD_LIB_DIR").is_some() {
        println!("cargo:rustc-cfg=radinvfx_blood_native");
        println!("cargo:rerun-if-env-changed=RADINVFX_BLOOD_LIB_DIR");
    }
}
