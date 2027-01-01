# CamDesk — Turn Your Phone Into a Low-Latency 4K PC Webcam

[![Release](https://img.shields.io/github/v/release/riyazalsodie/RYZ-CamDesk?include_prereleases&style=flat-square&color=6ef28a&labelColor=0a0d12)](https://github.com/riyazalsodie/RYZ-CamDesk/releases)
[![Status](https://img.shields.io/badge/status-public%20beta-6ef28a?style=flat-square&labelColor=0a0d12)](CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/riyazalsodie/RYZ-CamDesk/ci.yml?style=flat-square&label=CI&labelColor=0a0d12)](https://github.com/riyazalsodie/RYZ-CamDesk/actions/workflows/ci.yml)
[![Platform](https://img.shields.io/badge/platform-Windows%20%2B%20Android-1e2530?style=flat-square&labelColor=0a0d12)](https://github.com/riyazalsodie/RYZ-CamDesk/releases)
[![Built with](https://img.shields.io/badge/built%20with-Rust%20%2B%20Tauri%20v2%20%2B%20Kotlin-6ef28a?style=flat-square&labelColor=0a0d12)](https://tauri.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-1e2530?style=flat-square&labelColor=0a0d12)](LICENSE)

> **Public Beta (`v1.0.0-beta.1`)** — CamDesk is ready for early testing and feedback. Please report bugs or device-specific camera quirks via [GitHub Issues](https://github.com/riyazalsodie/RYZ-CamDesk/issues).

**CamDesk** is a free, open-source, **zero-cloud phone-as-webcam studio** for **Windows 10/11** and **Android**. Stream live **Raw full-sensor, 1080p, 2K, 4K, or Sensor Max** video over **local Wi-Fi** or **USB (ADB)** straight into **OBS Studio, Zoom, Google Meet, Microsoft Teams, Discord, and Streamlabs** through a bundled 64-bit DirectShow virtual camera — with **no account, no watermark, no subscriptions, and no cloud relay**.

If you want a private, lightweight, local-first open-source alternative to Camo Studio, DroidCam, or Iriun Webcam, CamDesk runs directly between your phone and PC on your own network.

![CamDesk Studio](docs/screenshots/studio.png)

## Why CamDesk?

- **Built for low latency on local Wi-Fi & USB** — Direct `ws://` transport with `TCP_NODELAY`, `IPTOS_LOWDELAY`, adaptive zero-backlog frame dropping, and a native C++ YUV pipeline (`libcamdesk_native.so`) + multi-threaded JPEG encoding on Android.
- **No browser delay required** — Use the native **CamDesk Camera** Android app for real-time capture with low-latency Wi-Fi locking and a foreground camera service, *or* fall back to the built-in zero-install phone web client (iPhone & Android) anytime.
- **Raw (full sensor) or 16:9 crop** — Choose **Raw (Full)** to see your entire uncropped camera frame, or switch to **16:9 Wide** from either the PC or phone.
- **Built-in 64-bit DirectShow virtual camera** — One-click setup powered by an embedded UnityCapture-based filter (`CamDesk Virtual Camera`). Appears as a standard webcam in Zoom, Meet, Teams, OBS, Discord, and FFmpeg.
- **100% private & local-first** — No sign-in, no analytics, no telemetry, and no video saved to disk unless you press **Snapshot**. See [PRIVACY.md](PRIVACY.md).

## Feature Highlights

### Connect Your Way
- **Native Android App (Recommended for low latency)** — Scan the QR code in CamDesk Studio with the CamDesk Camera Android app; connects over direct local `ws://` with no certificate warnings.
- **Wi-Fi QR Code (Browser fallback)** — Works on **iPhone (Safari)** and **Android (Chrome)** with nothing to install via the embedded HTTPS relay (`https://<lan-ip>:4748/connect?t=TOKEN`).
- **USB Cable (Android + ADB)** — Automatic `adb reverse` port tunneling over `localhost` for rock-solid wired streaming without Wi-Fi.
- **Manual IP & Pairing Code** — Connect directly using your PC's LAN IP, HTTP port (`4747`), and session pairing code (regenerated on every launch).

### Live Studio Controls
- **Lens switching** — Toggle Front / Back camera from PC or phone; stays in sync both ways.
- **Framing** — **Raw (Full)** uncropped sensor view or **16:9 Wide** webcam crop.
- **Resolution & Frame Rate** — `720p`, `1080p`, `1440p (2K)`, `4K`, and **`Sensor Max`** at `24`, `30`, `60`, and `120 fps` (capabilities reported live from your active phone lens).
- **Color looks & adjustments** — `Original`, `Natural`, `Golden`, `Arctic`, `Mono`, `Vivid`, and `Cinema`, plus Brightness, Contrast, Saturation, Zoom (`1.00–3.00×`), and JPEG Quality.
- **Utilities** — Mirror video, back-camera Flashlight/Torch, rule-of-thirds guide grid, Pause/Freeze, Fullscreen preview, Snapshots (`Pictures\CamDesk`), and keyboard shortcuts (`Space`, `M`, `G`, `S`, `F`).
- **Scene Presets** — Dedicated **Presets** page with one-click setups: Quick Call, Boardroom, Creator, Cinema, After Hours, and Podcast Studio.
- **Virtual Camera Output** — Install, start, stop, or uninstall `CamDesk Virtual Camera` directly from **Studio** or **Settings**. Also exposes a token-protected local MJPEG URL (`/stream.mjpg?t=TOKEN`).

### Native Android App (`com.camdesk.camera`)
- Direct **Camera2** capture with `SessionConfiguration` session parameters, `TEMPLATE_RECORD`, EIS disabled (cuts 33–50 ms buffering latency & avoids sensor cropping), and 50/60 Hz antibanding disabled at ≥ 60 fps.
- **Native C++ (`libcamdesk_native.so`)** single-pass YUV_420_888 → rotate / mirror / zoom / crop / color-grade → NV21 processor with a 4-thread encoder pool.
- Offline **ZXing QR scanner** (no Google Play Services required).
- Foreground camera service with `WIFI_MODE_FULL_LOW_LATENCY`, wake lock, notification Stop button, and **OLED Dim mode** for long calls.

## Screenshots

| Pairing | Presets |
| --- | --- |
| ![Pairing dialog](docs/screenshots/pairing.png) | ![Scene presets](docs/screenshots/presets.png) |

| Devices | Settings |
| --- | --- |
| ![Devices](docs/screenshots/devices.png) | ![Settings](docs/screenshots/settings.png) |

| Phone browser client — start | Phone browser client — live |
| --- | --- |
| ![Phone browser client start](docs/screenshots/phone-start.png) | ![Phone browser client live](docs/screenshots/phone-live.png) |

*Fine-tune color looks, brightness, contrast, saturation, zoom, and quality live — or test everything anytime with **Preview demo**.*

![CamDesk Studio — Look controls & live preview](docs/screenshots/studio-demo.png)

## Architecture

```text
┌──────────────────── Phone (Native Android App / Browser) ─────────────────────┐
│  Camera2 YUV_420_888 → C++ rotate/crop/mirror/grade → JPEG (4-thread pool)    │
│  WebSocket client: TCP_NODELAY · IPTOS_LOWDELAY · zero-backlog frame drop     │
└──────────────────────────────────┬────────────────────────────────────────────┘
                                   │ ws://<pc>:4747/ws/phone?t=TOKEN  (Native App)
                                   │ wss://<pc>:4748/ws/phone?t=TOKEN (Browser Wi-Fi)
                                   │ ws://localhost:4747/ws/phone?t=TOKEN (USB ADB)
                                   ▼
┌───────────────────────── Rust / Tauri v2 Desktop App ─────────────────────────┐
│  axum HTTP (4747) + HTTPS (4748) relay                                        │
│   • Token auth, bidirectional lens/torch/framing/settings sync, telemetry     │
│   • Binary JPEG broadcast → /ws/viewer (desktop preview canvas)               │
│   • Token-protected MJPEG endpoint (/stream.mjpg?t=TOKEN)                     │
│  Virtual camera writer: JPEG decode → shared memory → DirectShow filter       │
└──────────────────────────────────┬────────────────────────────────────────────┘
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
      React 19 Studio Viewfinder     CamDesk Virtual Camera (DirectShow x64)
     (Raw object-contain / 16:9)     → OBS · Zoom · Meet · Teams · Discord
```

## Quick Start (Beta)

1. Download **`camdesk.exe`** (Windows x64) and **`app-release.apk`** (Android 8.0+) from the [latest release](https://github.com/riyazalsodie/RYZ-CamDesk/releases).
2. Run **`camdesk.exe`** on your Windows PC. Allow it on **Private networks** if Windows Defender Firewall prompts (ports `4747` / `4748`).
3. Install **`app-release.apk`** on your Android phone (or skip the APK to use Safari/Chrome over Wi-Fi).
4. In CamDesk on PC, click **Pair phone** to show the QR code.
5. Open **CamDesk Camera** on your phone, tap **Scan QR Code**, and point at the screen (make sure both devices are on the same Wi-Fi — **5 GHz** is recommended).
6. Click **Go live on PC** (approve the one-time Windows UAC prompt to register the virtual camera).
7. Select **CamDesk Virtual Camera** inside OBS, Zoom, Google Meet, Microsoft Teams, or Discord.

### USB Mode (Android + ADB)
Enable **Developer options → USB debugging**, connect a USB data cable, tap **Allow** on your phone, and use **Pair phone → USB cable → Connect over USB**. CamDesk sets up `adb reverse` automatically.

## Building from Source

### Prerequisites
- **PC app:** Windows 10 (19041+) / Windows 11 (x64), Node.js 20+, Rust stable (MSVC toolchain), Visual Studio C++ Build Tools, WebView2 Runtime.
- **Android app:** JDK 17 or 21, Android SDK (`compileSdk 36`), NDK `28.2.13676358`, CMake `3.22.1`.

### Desktop App (Windows)
```powershell
npm install
npm run tauri dev           # development mode
npm run tauri build         # release exe + NSIS installer
```

To build only the release executable without bundling an installer:
```powershell
npx tauri build --no-bundle
```

### Android App (`com.camdesk.camera`)
```powershell
cd android
.\gradlew.bat testDebugUnitTest assembleRelease
```

Outputs:
- `src-tauri\target\release\camdesk.exe`
- `android\app\build\outputs\apk\release\app-release.apk`

### Running Tests
```powershell
# Frontend type-check + build
npx tsc --noEmit
npm run build

# Android unit tests
cd android
.\gradlew.bat testDebugUnitTest

# DirectShow virtual camera test (requires installed driver + FFmpeg)
cd src-tauri
cargo test --lib virtual_camera_delivers_frames_to_directshow -- --ignored --nocapture
```

## Known Beta Limitations

- **60 fps on vendor-capped phones:** Some Android devices (e.g., certain Vivo/iQOO/Xiaomi models) cap Camera2 `YUV_420_888` streams to **30 fps** in their HAL even when the stock camera records 60 fps. CamDesk shows your phone lens's reported max (`W×H · N fps`) and displays a diagnostic pill if output drops below 60 fps. Hardware `MediaCodec` H.264/HEVC streaming is planned for a future release.
- **Windows-only virtual camera (64-bit DirectShow):** 32-bit-only legacy apps and Store apps requiring Media Foundation will not list `CamDesk Virtual Camera`. OBS, Zoom, Meet, Teams, Discord, Streamlabs, and FFmpeg work natively.
- **Local network only:** CamDesk is designed strictly for your LAN or USB tunnel. Do not forward ports `4747`/`4748` to the public internet.
- **Not yet included:** Audio/virtual microphone, AI background blur/segmentation, recording, and RTMP streaming.

## Privacy & Security

CamDesk has **no accounts, no analytics, no telemetry, and no cloud servers**. Frames move directly from your phone to your PC over your LAN or USB cable, guarded by a session pairing token generated every launch.

- Full privacy details: [PRIVACY.md](PRIVACY.md)
- Vulnerability reporting: [SECURITY.md](SECURITY.md)

## Repository Layout

```text
RYZ-CamDesk/
├── src/                      # React 19 + Tailwind v4 + shadcn/ui desktop studio
├── src-tauri/                # Rust + Tauri v2 relay, TLS, ADB, virtual camera writer
│   ├── assets/phone/         # Zero-install phone browser client
│   └── resources/            # Embedded CamDeskVirtualCamera.dll
├── android/                  # Native Kotlin + Compose + Camera2 + C++ NDK app
├── vcam-driver/              # 64-bit DirectShow filter source (UnityCapture MIT base)
├── docs/screenshots/         # README screenshots
└── .github/                  # Issue/PR templates and CI workflow
```

## Credits & Licenses

- Built on [UnityCapture](https://github.com/schellingb/UnityCapture) by Bernhard Schelling (MIT) and UnityCam by MHD Yamen Saraiji for the DirectShow filter base (`vcam-driver/LICENSE`).
- Powered by [Tauri](https://tauri.app), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com), [axum](https://github.com/tokio-rs/axum), [rcgen](https://github.com/rustls/rcgen), [OkHttp](https://square.github.io/okhttp/), and [ZXing](https://github.com/zxing/zxing).

## Community & License

- [MIT License](LICENSE)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Contributing](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)
- [Privacy Policy](PRIVACY.md)
- [Changelog](CHANGELOG.md)
- [Cite this repository](CITATION.cff)
