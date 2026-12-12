<div align="center">

<img src="./.github/assets/hero-banner.svg" alt="Coconut Client Animated Banner" width="100%" />

<br />

[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-white?style=for-the-badge)](./LICENSE)
[![Minecraft](https://img.shields.io/badge/Minecraft-1.21.11_Fabric-white?style=for-the-badge)](#)
[![Stack](https://img.shields.io/badge/Electron_+_Rust_Core-white?style=for-the-badge)](#)

**A modern, privacy-first open-source Minecraft launcher & Fabric 1.21.11 client mod crafted with an Apple Liquid Glass interface.**

</div>

---

## Highlights

- **Apple Liquid Glass UI**: Frosted glass panels, spring-physics tab pills, smooth inertia wheel scrolling, and subtle macOS-inspired interaction sounds.
- **Native Rust Core (`@coconut/core`)**: Fast Minecraft instance management, Microsoft OAuth2 login, Modrinth downloads, and Java detection via N-API.
- **3D Winterdorf Title Screen (`1.21.11`)**: Live 3D lobby world with warm sunrise lighting, hover-zoom & 360° skin rotation, native nametag with Coconut badge, and cover-tinted Spotify/media widget.
- **Modrinth & Profile Manager**: Compact browse list with instant install animations, `.jar` drag-and-drop, live logs, screenshots viewer, and `.mrpack` export.
- **Wardrobe & 3D Skin Viewer**: Animated 3D skin preview, Slide-to-Confirm apply control, and username/UUID/PNG skin importer.
- **Privacy-First Diagnostics**: Opt-in first-launch consent (`ConsentModal`), PII-scrubbed Sentry error reporting, and cookieless Umami analytics.

---

## Project Structure

```text
monkeyclient/
├── apps/
│   ├── launcher/       # Electron + React + Framer Motion + Tailwind UI
│   ├── client-mod/     # Fabric 1.21.11 client mod (3D lobby, HUD, nametag badge)
│   └── api/            # Lightweight backend API (manifest, cosmetics, Tebex webhooks)
├── crates/
│   └── coconut-core/   # Native Rust N-API core (auth, launcher, Modrinth)
└── packages/
    └── shared-types/   # Shared TypeScript interfaces across launcher & API
```

---

## Development Setup

### Prerequisites
- **Node.js** 20+
- **Rust** (`cargo`)
- **Java 21** (for `apps/client-mod`)

### Build & Run

```bash
# 1. Install dependencies
npm install

# 2. Build shared types & native Rust core
npm run build:types
npm run build:core

# 3. Build & launch the Electron launcher
npm run build:launcher
cd apps/launcher && npx electron .
```

### Optional: Backend API & Client Mod

```bash
# Run local backend API (port 4780)
npm run dev:api

# Build Fabric 1.21.11 client mod
cd apps/client-mod
gradle build --no-daemon
```

---

## License

Licensed under the **GNU General Public License v3.0 (GPL-3.0)**.
