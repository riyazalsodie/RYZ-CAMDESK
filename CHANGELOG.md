# Changelog

All notable changes to CamDesk are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
this project uses [Semantic Versioning](https://semver.org/).

## [1.0.0-beta.1] - 2027-01-01

First public beta release of **CamDesk** (Windows desktop studio + native Android companion app).

### Added
- **Native Android companion app (`com.camdesk.camera`)** built with Kotlin, Jetpack Compose, direct Camera2 (`SessionConfiguration` + `TEMPLATE_RECORD`), and a native C++ YUV processor (`libcamdesk_native.so`) with a 4-thread JPEG encoder pool.
- **Direct low-latency LAN & USB transport** (`ws://` with `TCP_NODELAY`, `IPTOS_LOWDELAY`, `WIFI_MODE_FULL_LOW_LATENCY`, adaptive zero-backlog frame dropping, and offline ZXing QR scanner).
- **Framing & sensor capabilities** — switch between **Raw (Full)** uncropped sensor view and **16:9 Wide** crop from PC or phone; adds **`Sensor Max`** resolution, live hardware capability reporting (`supportedResolutions`, `supportedFps`, `rawWidth × rawHeight`), and `120 fps` option when reported by the active lens.
- **Windows 11 native rounded window corners** (`DWMWA_WINDOW_CORNER_PREFERENCE = DWMWCP_ROUND`) and rounded OLED-black UI across all desktop pages.
- **Redesigned desktop studio** — simplified `Camera`, `Look`, and `Output` control tabs, slimmer sidebar, cleaner `Studio`, `Devices`, `Presets`, and `Settings` pages, and Scene Presets moved exclusively to the **Presets** workspace.
- **Camera2 60 fps fixes & diagnostics** — `SessionConfiguration.sessionParameters`, `SCALER_AVAILABLE_STREAM_USE_CASES_VIDEO_RECORD` (API 33+), `CONTROL_AE_ANTIBANDING_MODE_OFF` at ≥ 60 fps, wider `0.72×` pacing window, lens picker preferring high-FPS camera IDs, and live amber `Cam / Out / AE / Enc` readout when fps falls short of target.
- **Embedded 64-bit DirectShow virtual camera** (UnityCapture MIT base) with one-click UAC setup/uninstall, snapshot saving (`Pictures\CamDesk`), zero-install browser fallback client, and ADB USB auto-tunnel.
- **Community, privacy, security & CI files** — MIT `LICENSE`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `PRIVACY.md`, `CITATION.cff`, issue/PR templates, and GitHub Actions CI workflow.

