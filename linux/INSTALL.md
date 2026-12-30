# CineTrackr Linux Installation Manual

This guide covers everything needed to install and run **CineTrackr** on a Linux desktop—either directly as a local Node.js web app or packaged as a standalone **Flatpak** desktop application with its own launcher icon.

---

## 1. Download & Extract the Project

1. In Google AI Studio, click **Download App** (Export) to download the project `.zip` archive.
2. Open a terminal and extract the archive into a folder of your choice:

```bash
mkdir -p ~/Apps/cinetrackr
unzip ~/Downloads/cinetrackr*.zip -d ~/Apps/cinetrackr
cd ~/Apps/cinetrackr
```

---

## 2. Option A — Quick Local Install (Recommended, No Flatpak Required)

This runs CineTrackr locally on `http://localhost:3000` using Node.js 22+.

### Step 1: Install Node.js 22+

Check if Node.js 22 or newer is already installed:

```bash
node -v
```

If you need Node.js 22+, install it for your distribution:

- **Ubuntu / Debian / Linux Mint / Pop!_OS**:
  ```bash
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
  ```
- **Fedora**:
  ```bash
  sudo dnf install -y nodejs22
  ```
- **Arch Linux / Manjaro**:
  ```bash
  sudo pacman -S --needed nodejs npm
  ```

### Step 2: Run the Launcher

Make the launcher executable and run it:

```bash
chmod +x linux/run-linux.sh
./linux/run-linux.sh
```

The script automatically installs npm packages (if missing), builds or refreshes the production bundle whenever source files change, starts the local server on port `3000`, and opens `http://localhost:3000` in your default browser once ready.

> **Tips:**
> - Force a fresh build with `./linux/run-linux.sh --rebuild`
> - Use a different port with `PORT=8080 ./linux/run-linux.sh`

---

## 3. Option B — Build & Install as a Flatpak Desktop App

This builds the **native Rust/WebKitGTK** version of CineTrackr (no Node server, no Electron) as a sandboxed Flatpak with a launcher icon. Node and Rust are provided by Flatpak SDK extensions, so you do **not** need them installed on the host.

```bash
# Fedora
sudo dnf install -y flatpak flatpak-builder

./linux/build-flatpak.sh            # build + install for your user
flatpak run com.cinetrackr.App      # or launch from the app menu
```

The script adds Flathub, pulls the GNOME 50 runtime and SDK extensions, compiles everything (needs internet during the build; the first build takes several minutes) and installs it.

To create a single shareable file: `./linux/build-flatpak.sh --bundle` → `CineTrackr.flatpak`.

Data lives in `~/.var/app/com.cinetrackr.App/data/cinetrackr`.

---

## 4. Using CineTrackr & Backups

- Click **`+`** in the top-left header to search the live IMDb catalog and add movies or TV series.
- Use **`All`**, **`Movies`**, and **`TV Series`** in the top bar to filter by format, and switch between **`Watchlist`** and **`Watched`** tabs (or use the header `✓` button) to separate unwatched picks from finished titles.
- Switch between **Light** and **Dark** themes anytime with the Sun/Moon button in the top-right header.
- Click any poster to rate (`1–10`), write or edit a review, mark favorites, or—for TV series—browse seasons, view season-specific info, and check off watched episodes.
- Your collection is saved locally:
  - **Option A (Browser)**: Saved in your browser's `localStorage` for `http://localhost:3000`.
  - **Option B (Flatpak)**: Saved in `~/.var/app/com.cinetrackr.App/data/cinetrackr`.
- Use the top-right menu (`☰`) → **Backup / Restore JSON** to export or import a portable backup anytime.

---

## 5. Updating or Uninstalling

### Update
Replace the project files with a newer export, then re-run:
- **Option A**: `./linux/run-linux.sh --rebuild`
- **Option B**: `./linux/build-flatpak.sh`

### Uninstall
- **Option A**: Delete the `~/Apps/cinetrackr` folder.
- **Option B (Flatpak)**:
  ```bash
  flatpak uninstall --user com.cinetrackr.App
  ```
  *(Add `--delete-data` if you also want to erase `~/.var/app/com.cinetrackr.App/`.)*
