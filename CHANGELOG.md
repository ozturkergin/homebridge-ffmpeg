# Changelog

All notable changes to this project will be documented in this file.

## [1.1.3](https://github.com/ozturkergin/homebridge-ffmpeg) (2026-12-24)

### Security & Dependencies

- **Removed `@homebridge/camera-utils` (and transitive `ffmpeg-for-homebridge`, `systeminformation`, `execa`, `cross-spawn`, `rxjs`, `tar`):** The plugin now defaults `videoProcessor` to system `ffmpeg` on `PATH` (preinstalled on official Homebridge images, or configurable via `videoProcessor`), eliminating install-time binary download scripts and dozens of unused transitive dependencies.
- **Built-in Zero-Dependency MQTT 3.1.1 Client (`src/mqttClient.ts`):** Replaced the `mqtt` package with a minimal native `node:net` / `node:tls` MQTT 3.1.1 client supporting `mqtt://`, `mqtts://`, username/password auth, topic subscriptions, QoS 0/1/2 delivery, keep-alive pings, exponential backoff reconnect, and clean shutdown on `APIEvent.SHUTDOWN`.
- Reduced production runtime dependencies to only `@homebridge/plugin-ui-utils` and `pick-port`, resolving all High and Medium Socket.dev dependency alerts.

## [1.1.2](https://github.com/ozturkergin/homebridge-ffmpeg) (2026-12-03)

### Fixes

- Enabled built-in `go2rtc` by default (`go2rtc.enabled !== false`) and expanded the `Built-in go2rtc` settings section so the WebUI (`http://<homebridge-ip>:1984`) starts immediately out of the box after installing.
- Fixed archive binary lookup in `Go2RtcManager.ensureBinary()` for `.zip` and `.tar.gz` releases where the extracted executable includes the platform suffix (e.g., `go2rtc_windows_amd64.exe`).

## [1.1.1](https://github.com/ozturkergin/homebridge-ffmpeg) (2026-12-03)

### Changes

- **Standalone Plugin ID & Author Metadata:** Renamed npm package / Homebridge plugin identifier to `homebridge-camera-ffmpeg-ergin` (author: `Ergin Ozturk`) so Homebridge UI no longer confuses it with upstream `@homebridge-plugins/homebridge-camera-ffmpeg` or shows false update prompts. Updated custom UI Support links to point to this repository.
- **Detailed `go2rtc` Startup & Stream Logs:** Added a startup banner logging the `go2rtc` version, PID, detected LAN WebUI URL, API & Streams endpoints, API auth status, loopback RTSP address, `go2rtc.yaml` path, configured Xiaomi account IDs (with tokens redacted), and all active streams with their RTSP & snapshot URLs.

## [1.1.0](https://github.com/ozturkergin/homebridge-ffmpeg) (2026-12-02)

### Features

- **Built-in `go2rtc` (`v1.10.0`) Integration:**
  - Automatically downloads and manages the official [`AlexxIT/go2rtc`](https://github.com/AlexxIT/go2rtc) `v1.10.0` binary for your platform/architecture with pinned SHA-256 verification and zero extra npm dependencies (`src/go2rtc.ts`).
  - Persists `go2rtc.yaml` in Homebridge storage (`mode 0600`) so Xiaomi/Mi Home login sessions added via the WebUI (`Add -> Xiaomi`) survive restarts.
  - Binds the `go2rtc` RTSP bridge strictly to loopback (`127.0.0.1`) and cleanly stops the managed process on Homebridge shutdown.
  - Added `go2rtc` global settings and per-camera `videoConfig.go2rtcSource` / `videoConfig.go2rtcStream` options in `config.schema.json` and `src/platform.ts`, auto-populating FFmpeg `source` and `stillImageSource` (`frame.jpeg`) URLs.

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
