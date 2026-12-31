use std::env;
fn main() {
    println!("cargo:rustc-check-cfg=cfg(radinvfx_blood_native)");
    if env::var_os("RADINVFX_BLOOD_LIB_DIR").is_some() {
        println!("cargo:rustc-cfg=radinvfx_blood_native");
        let dir = env::var("RADINVFX_BLOOD_LIB_DIR").expect("checked above");
        println!("cargo:rustc-link-search=native={dir}");
        println!("cargo:rustc-link-lib=dylib=radinvfx_blood");
        println!("cargo:rerun-if-env-changed=RADINVFX_BLOOD_LIB_DIR");
    }
}
