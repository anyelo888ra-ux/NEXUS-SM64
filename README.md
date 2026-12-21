# NEXUS-SM64

**Nintendo 64 emulator frontend powered by WebAssembly.**

NEXUS-SM64 is a browser-based N64 launcher with local ROM selection and an integrated WebAssembly emulator core.

## Included

- Local drag-and-drop and file picker for `.z64`, `.n64` and `.v64`.
- ROM byte-order normalization and basic header inspection.
- N64Wasm core (a WebAssembly port of RetroArch ParaLLEl / Mupen64Plus).
- Keyboard and gamepad input handled by the core.
- Audio and WebGL rendering through the emulator runtime.
- Dedicated player view with fullscreen, settings and controls panels.
- ROM data stays in browser memory and is not uploaded by this site.
- GitHub Pages deployment includes the favicon and the complete `core/` runtime.

## Emulator core and attribution

The `core/` directory contains the browser build of [N64Wasm](https://github.com/nbarkhina/N64Wasm), by Neil Barkhina. N64Wasm is distributed under the MIT License; its license notice is included at `core/LICENSE-N64Wasm.txt`. The compiled runtime is provided as WebAssembly and JavaScript glue.

N64Wasm is based on the RetroArch ParaLLEl / Mupen64Plus codebase. Third-party components retain their respective licenses and notices. Review upstream notices before redistributing modified builds.

## Run locally

Serve the repository root through a local HTTP server, then open `index.html`. The WebAssembly runtime fetches files from `core/`; opening the page directly as a `file://` URL may block those requests.

## ROM and copyright policy

No commercial game ROMs, game assets, or user ROM files are included or hosted here. Only select game data that you are legally entitled to use. NEXUS-SM64 does not provide ROM download links.

## Deployment

Set **Settings → Pages → Build and deployment → GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the root frontend, favicon and `core/` runtime after pushes to `main`.

## Project license

Original NEXUS-SM64 frontend code is released under the repository's MIT License. N64Wasm and other third-party components remain subject to their own licenses.
