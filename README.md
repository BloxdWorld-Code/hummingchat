<div align="center">
  <img src="./public/favicon.svg" alt="HummingChat Logo" width="84" height="84" />
  <h1>HummingChat</h1>
  <p><strong>A lightweight, frontend-only Matrix chat client built with React, TypeScript, and Vite.</strong></p>
  <p>Zero custom backend • Official Matrix SSO Sign Up & Login • Aspen + Rose UI</p>
</div>

---

**Live site:** https://bloxdworld-code.github.io/hummingchat

## Features

- **100% Frontend Architecture:** Runs completely in the browser using `matrix-js-sdk`—no custom server or database required.
- **Official Matrix Account Creation & SSO:** Redirects directly to your homeserver's official registration and SSO flow (`matrix.org`, Google, GitHub, Apple) and handles token exchange automatically.
- **Cross-App Room Federation:** Join public rooms (`#matrix:matrix.org`) or create new public and private rooms that friends on **Element** and other Matrix clients can join immediately.
- **Authenticated Media Avatars:** Loads user and room profile pictures via Matrix's authenticated media endpoints (`Authorization: Bearer`) and supports global avatar uploads.
- **Responsive Drawer Navigation:** Clean desktop sidebar that collapses into a smooth slide-out hamburger drawer on phones and tablets.

## Tech Stack

- **UI & Language:** React 18, TypeScript (TSX), Custom SVG Icons, Vanilla CSS (Aspen + Rose palette)
- **Protocol SDK:** [`matrix-js-sdk`](https://github.com/matrix-org)
- **Build & Hosting:** Vite + GitHub Actions -> GitHub Pages

## Quick Start for Users

1. Open the live **HummingChat** GitHub Pages link.
2. Keep the default homeserver (`https://matrix.org`) or enter any federated Matrix server URL.
3. Click **Create Official Matrix Account** (or **Continue with Matrix SSO**) to sign in.
4. Join a public room like `#BloxdWorldCode:matrix.org` or click **+ Create New Room** in the sidebar.

## Limitations

- **Unencrypted Rooms Only:** HummingChat intentionally omits the heavy WebAssembly E2EE crypto engine to stay fast and zero-config in static hosting. Rooms created in HummingChat are unencrypted by default so messages sync cleanly between HummingChat and Element users.

## Project Structure

```text
├── .github/workflows/deploy.yml  # Automatic GitHub Pages CI/CD build
├── public/
│   ├── favicon.svg               # Custom HummingChat SVG emblem
│   └── 404.html                  # Branded GitHub Pages 404 fallback
├── src/
│   ├── App.tsx                   # Matrix SDK client, auth, and chat feed
│   ├── App.css                   # Aspen + Rose theme styles
│   ├── NavDrawer.tsx             # Responsive sidebar & mobile hamburger drawer
│   ├── NavDrawer.css             # Drawer transitions & mobile breakpoints
│   └── main.tsx                  # React entry point
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```
