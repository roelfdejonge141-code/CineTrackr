# CineTrackr — Standalone Rust Desktop Program

This folder contains a **standalone native Linux desktop application** built in Rust using **Tao**, **Wry** (GTK3 + WebKitGTK), **Reqwest** (`rustls`), and **RustEmbed**.

It embeds the entire frontend (`../dist`) and handles all IMDb, TVmaze, Wikidata, and poster requests directly in-process via a custom `cinetrackr://` URI protocol—**no HTTP server, no open ports, no Node.js runtime, and no browser tab required**. Your watchlist, watched archive, ratings, and reviews are persisted automatically in `~/.local/share/cinetrackr`.

## Prerequisites

1. **Rust toolchain** (`cargo` + `rustc`):
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```
2. **GTK 3 & WebKitGTK 4.1 development headers**:
   - **Ubuntu / Debian**:
     ```bash
     sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev build-essential pkg-config
     ```
   - **Fedora**:
     ```bash
     sudo dnf install webkit2gtk4.1-devel gtk3-devel pkgconf-pkg-config
     ```
   - **Arch Linux**:
     ```bash
     sudo pacman -S webkit2gtk-4.1 gtk3 base-devel
     ```
3. **Node.js** (only needed once to generate `../dist` if it is not already built).

## Build & Run

From the project root:

```bash
chmod +x rust/build-rust.sh
./rust/build-rust.sh --run
```

Or build manually (including in **GNOME Builder**):

```bash
# 1. Build the frontend bundle once into dist/
npm install && npm run build

# 2. Compile and launch the standalone desktop binary
cd rust
cargo build --release
./target/release/cinetrackr
```

In **GNOME Builder**, run step 1 once in the project root, open the `rust/` folder as your project, switch the build runtime to **Host System** if needed for system WebKitGTK headers/crates, and press **Run**.
