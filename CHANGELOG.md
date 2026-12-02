# Changelog

All notable changes to this project will be documented in this file.

## [1.0.0](https://github.com/ozturkergin/homebridge-ffmpeg) (2026-12-01)

### Initial Release

This is the initial release of `ozturkergin/homebridge-ffmpeg` by **Ergin Ozturk**, forked from [@homebridge-plugins/homebridge-camera-ffmpeg](https://github.com/homebridge-plugins/homebridge-camera-ffmpeg) (`v4.1.0`).

Special thanks to the original [homebridge-plugins/homebridge-camera-ffmpeg](https://github.com/homebridge-plugins/homebridge-camera-ffmpeg) repository, [Khaos Tian](https://github.com/KhaosT), [Sunoo](https://github.com/Sunoo), and the [Homebridge](https://github.com/homebridge) community for their foundational work and ongoing efforts.

### Changes

- **Node.js Compatibility:** Updated `engines.node` to `^22.12.0 || ^24 || ^26` for full compatibility with Node.js v26 and current Homebridge versions.
- **Dependency Security Updates:** Upgraded runtime and development dependencies and added scoped overrides to resolve all reported `npm audit` vulnerabilities (0 vulnerabilities).
- **Source Security Hardening:**
  - Replaced unsafe `.innerHTML` writes with `.textContent` and added `rel="noopener noreferrer"` to external links in the Homebridge custom UI (`src/homebridge-ui/public/index.html`).
  - Protected the HTTP automation endpoint against malformed URL `URIError` crashes and reflected XSS (`Content-Type: application/json; charset=utf-8` and `X-Content-Type-Options: nosniff`), and added HTTP/MQTT error handlers (`src/platform.ts`).
  - Restricted internal prebuffer TCP listeners strictly to loopback (`127.0.0.1`) and added MP4 box length validation (`src/recordingDelegate.ts`).
  - Redacted embedded URL credentials (`rtsp://user:pass@...`, `https://user:pass@...`) in logged FFmpeg commands (`src/settings.ts`, `src/ffmpeg.ts`, `src/streamingDelegate.ts`, `src/prebuffer.ts`).
  - Fixed shutdown cleanup of active streaming sessions (`src/streamingDelegate.ts`) and cross-platform UI path/build handling (`src/homebridge-ui/server.ts`, `package.json`).
