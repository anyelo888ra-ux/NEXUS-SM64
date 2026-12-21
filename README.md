# NEXUS-SM64

**A browser-based Nintendo 64 / WebGL research project.**

NEXUS-SM64 is an independent project exploring a browser frontend, local ROM inspection and a future Nintendo 64 emulation core.

> **Current status:** this repository currently contains a WebGL initialization test and a local N64 ROM-header checker. It does **not** emulate Nintendo 64 games yet. The interface must not be mistaken for a working emulator.

## Current features

- Responsive browser interface.
- WebGL context initialization test.
- Local-only file inspection for `.z64`, `.n64` and `.v64`.
- N64 byte-order signature detection and basic header title inspection.
- The selected ROM is read in the browser; it is not uploaded by this site.
- GitHub Pages deployment through GitHub Actions.

The Super Mario 64 title match is only a header-text hint. It is not a cryptographic verification and cannot establish that a ROM is genuine, unmodified or legally obtained.

## Run locally

Open `index.html` in a modern browser, or serve the repository folder with any static HTTP server.

## Roadmap

1. Establish the frontend and WebGL test surface.
2. Define a legally distributable emulator-core integration and its license requirements.
3. Implement or integrate CPU, memory, graphics, audio and controller emulation.
4. Add accurate ROM compatibility checks and test fixtures that do not contain copyrighted game data.
5. Add controller mapping, save states and performance profiling.

## ROM and copyright policy

No commercial game ROMs, game assets, BIOS files or copyrighted game data are included or hosted here. Only use game data that you are legally entitled to use. This project does not provide ROM download links.

## Deployment

Enable **Settings → Pages → Build and deployment → GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the static site after pushes to `main`.

## License

The original code in this repository is released under the MIT License. Third-party emulator components, if added later, must retain their own licenses and notices.
