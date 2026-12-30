use std::{path::PathBuf, process::Command};

fn main() {
    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let root_dir = manifest_dir.parent().expect("Rust crate must sit inside project root");
    let dist_dir = root_dir.join("dist");
    let dist_index = dist_dir.join("index.html");

    println!("cargo:rerun-if-changed=../dist");

    if !dist_index.is_file() {
        let has_pkg = root_dir.join("package.json").is_file();
        let has_modules = root_dir.join("node_modules").is_dir();

        if has_pkg && has_modules {
            let status = Command::new("npm")
                .arg("run")
                .arg("build")
                .current_dir(root_dir)
                .status();

            if let Ok(exit) = status {
                if !exit.success() {
                    panic!(
                        "Failed to build frontend bundle in {}. Run 'npm run build' in the project root first.",
                        root_dir.display()
                    );
                }
            }
        }
    }

    if !dist_index.is_file() {
        panic!(
            "\nMissing frontend bundle at '{}'.\n\
            Run 'npm install && npm run build' in the project root directory (or run './rust/build-rust.sh') before compiling with Cargo or GNOME Builder.\n",
            dist_index.display()
        );
    }
}
