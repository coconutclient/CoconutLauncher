<div align="center">

<img src="./apps/client-mod/src/main/resources/assets/coconut-client/textures/logo.png" alt="Coconut Client" width="76" />

# Coconut Client

Open-source Minecraft launcher & Fabric `1.21.11` client mod.

</div>

---

## Overview

Coconut Client combines an **Electron + Rust (`@coconut/core`)** desktop launcher with a custom **Fabric `1.21.11`** client mod, designed around a clean frosted glass interface and low-overhead performance.

- **Launcher**: Instance & Modrinth manager, `.jar` drag-and-drop, `.mrpack` export, live logs, 3D skin wardrobe, and Microsoft OAuth2 login.
- **Client Mod (`1.21.11`)**: Custom title screen with live 3D lobby worlds, interactive 3D avatar preview, nametag client badges, HUD editor, and media integration.
- **Backend API (`apps/api`)**: Lightweight Node HTTP service for remote manifests, cosmetics sync, crash reports, and Tebex webhooks.

## Workspace

```text
├── apps/
│   ├── launcher/       # Electron, React, Tailwind CSS, Framer Motion
│   ├── client-mod/     # Fabric 1.21.11 client mod (Java 21)
│   └── api/            # Backend API (manifest, cosmetics, webhooks)
├── crates/
│   └── coconut-core/   # Rust N-API core (auth, launching, Modrinth)
└── packages/
    └── shared-types/   # Shared TypeScript definitions
```

## Build from Source

Requires **Node.js 20+**, **Rust (`cargo`)**, and **Java 21**.

```bash
npm install
npm run build:types
npm run build:core
npm run build:launcher
```

Run the launcher:

```bash
cd apps/launcher
npx electron .
```

Build the Fabric `1.21.11` mod:

```bash
cd apps/client-mod
gradle build --no-daemon
```

## License

[GPL-3.0](./LICENSE)
