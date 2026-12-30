# Running CineTrackr Locally on Linux

Export or download this project folder from AI Studio, extract it on your Linux machine, and open a terminal inside the project directory.

## Option 1: Run Directly with Node.js 22+ (Fastest)

```bash
chmod +x linux/run-linux.sh
./linux/run-linux.sh
```

To force a clean rebuild before starting:

```bash
./linux/run-linux.sh --rebuild
```

Or run step-by-step:

```bash
npm install
npm run build
NODE_ENV=production npm start
```

Your browser opens automatically at `http://localhost:3000`. Your **Watchlist**, **Watched** archive, ratings, and reviews persist locally in browser storage and can be exported/restored anytime via the header menu (`☰` → **Backup / Restore JSON**).

## Option 2: Build and Install as a Flatpak

1. Install prerequisites on your Linux distribution:
   - `flatpak` and `flatpak-builder`
   - Node.js 22+ (`npm`)
2. Install the required Freedesktop and Electron Flatpak runtimes:

```bash
flatpak remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install -y flathub \
  org.freedesktop.Platform//24.08 \
  org.freedesktop.Sdk//24.08 \
  org.freedesktop.Sdk.Extension.node22//24.08 \
  org.electronjs.Electron2.BaseApp//24.08
```

3. Build the production bundle and compile/install the Flatpak:

```bash
npm install
npm run build
flatpak-builder --user --install --force-clean build-dir linux/flatpak/com.cinetrackr.App.yml
```

4. Launch **CineTrackr** from your desktop application menu or run:

```bash
flatpak run com.cinetrackr.App
```

See `linux/INSTALL.md` for full distro-specific instructions, `.flatpak` bundle export, updating, and uninstalling.
