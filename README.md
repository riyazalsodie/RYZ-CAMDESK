# CamDesk — use your phone as a studio-grade PC webcam

CamDesk turns an iPhone or Android phone into a real webcam for your Windows PC. Pair by scanning a
QR code, tunnel over a USB cable, or open a private link. Then direct the feed from a true-black,
Aurora-Green desktop studio: switch front/back lenses, pick resolution and frame rate, zoom, grade
the image, and broadcast through the bundled **CamDesk Virtual Camera** to Zoom, Google Meet, OBS,
Microsoft Teams, Discord and any other 64-bit DirectShow app.

Built with **Rust**, **Tauri v2**, **React 19**, **Tailwind CSS v4** and **shadcn/ui** components.
No account, no cloud relay, no analytics — video travels directly between your phone and PC.

![CamDesk Studio](docs/screenshots/studio.png)

*No phone handy? Click **Preview demo feed** to explore the whole Studio workspace with a synthetic
signal — every look, framing and telemetry control still reacts live.*

![CamDesk Studio — demo feed](docs/screenshots/studio-demo.png)

## Feature highlights

### Connect your way
- **Wi-Fi QR pairing** — a real QR code points to an HTTPS page served by the embedded Rust relay
  (`https://<lan-ip>:4748/connect?t=TOKEN`). The phone client is a single responsive web page, so
  there is nothing to install on the phone.
- **USB cable (Android + ADB)** — CamDesk detects attached devices, runs `adb reverse` for the local
  relay port, and opens the camera page on the phone automatically. Because the phone loads it from
  `localhost`, the browser treats it as a secure context and skips the certificate notice.
- **Manual link** — copy the private pairing URL + 6-character code by hand, or launch the camera
  client on the PC itself for testing.
- **Recent devices** — remembers previously paired phones locally.

### Studio controls (apply live)
- **Lens switch** — Front / Back from the PC, or tap the lens toggle on the phone; both stay in sync.
- **Resolution** — 720p HD, 1080p Full HD, 1440p QHD or 4K Ultra HD.
- **Frame rate** — 24 / 30 / 60 fps (phone-side capture constraints + adaptive backpressure).
- **Mirror video**, **torch / fill light** (back camera, where the browser exposes it) and a
  **rule-of-thirds composition grid**.
- **Color looks** — Original, Natural, Golden, Arctic, Mono, Vivid and Cinema, rendered on the phone
  canvas so the look is identical in the PC preview and in apps consuming the virtual camera.
- **Fine tuning** — brightness, contrast, saturation, JPEG quality (bandwidth vs detail), and
  **1.00–3.00× digital zoom/crop** with quick 1× / 1.25× / 1.5× / 2× chips.
- **Publication controls** — freeze/resume the feed, capture a snapshot (saved to
  `Pictures\CamDesk`), fullscreen preview, and keyboard shortcuts (`Space`, `M`, `G`, `S`, `F`).

### Scene presets
Quick Call · Boardroom · Creator · Cinema · After Hours · Podcast Studio. Each preset applies a
complete recipe (resolution, fps, lens, mirror, zoom, look, grade, quality) in one click.

### CamDesk Virtual Camera
- Built-in 64-bit DirectShow source filter, based on the MIT-licensed UnityCapture filter.
- One-click **Set up & go live** with a single Windows UAC prompt; install/uninstall available in
  Settings. The DLL is embedded in the CamDesk executable and extracted on demand.
- Same pipeline verified end-to-end: phone → JPEG frames → Rust relay → shared-memory writer →
  `CamDesk Virtual Camera` → FFmpeg/DirectShow capture.
- When no phone is connected the virtual camera shows a tasteful standby test pattern instead of
  blank garbage frames.

### Interface
- OLED-black surfaces, hairline borders, Aurora-Green (#6EF28A) accent with lime highlights (#B8F35A),
  Geist Variable + Geist Mono typography, custom frameless titlebar, animated live viewfinder and
  telemetry strip (frame rate, bitrate, latency, output).
- Four workspaces: **Studio**, **Devices**, **Scene presets**, **Settings**.
- Phone client mirrors the same dark/green design and exposes a compact local lens/torch control,
  live sync tags, send-rate telemetry and a reconnect flow.

## Screenshots

| Pairing | Presets |
| --- | --- |
| ![Pairing dialog](docs/screenshots/pairing.png) | ![Scene presets](docs/screenshots/presets.png) |

| Devices | Settings |
| --- | --- |
| ![Devices](docs/screenshots/devices.png) | ![Settings](docs/screenshots/settings.png) |

| Phone client — start | Phone client — live |
| --- | --- |
| ![Phone start](docs/screenshots/phone-start.png) | ![Phone live](docs/screenshots/phone-live.png) |

## Architecture

```
┌──────────────────────────── Phone browser ────────────────────────────┐
│  /connect page (embedded HTML/CSS/JS)                                 │
│  getUserMedia → hidden canvas (mirror, zoom, look, grade) → JPEG blob │
└───────────────┬───────────────────────────────────────────────────────┘
                │ wss://<pc>:4748/ws/phone?t=TOKEN  (Wi-Fi, self-signed TLS)
                │ ws://localhost:4747/ws/phone?t=TOKEN (USB / adb reverse)
                ▼
┌──────────────────────────── Rust / Tauri v2 backend ───────────────────────────┐
│  axum HTTP (4747) + HTTPS (4748) servers                                       │
│   • token check, device hello/status/control/ping, latency measurement         │
│   • JPEG frame fan-out (tokio broadcast) → /ws/viewer (desktop preview)        │
│   • MJPEG endpoint /stream.mjpg?t=TOKEN (extra local stream URL)               │
│   • telemetry loop → Tauri events stream-stats / device-status / vcam-status   │
│  Persistent config: settings.json, recent.json, TLS cert/key per LAN IP        │
│  Virtual camera: embedded DLL → UAC regsvr32 → shared-memory frame writer      │
└───────────────────────────────┬────────────────────────────────────────────────┘
                                │ Tauri IPC + events
                                ▼
┌──────────────────────────── React 19 + shadcn/ui frontend ─────────────────────┐
│  Studio viewfinder (WebSocket → canvas), inspector, presets, pairing dialog,   │
│  devices / settings pages, telemetry, keyboard shortcuts, toasts               │
└────────────────────────────────────────────────────────────────────────────────┘
                                │
                                ▼
                 CamDesk Virtual Camera (DirectShow, 64-bit)
                 → Zoom · Meet · Teams · OBS · Discord · FFmpeg …
```

### Why WebSocket + canvas for the PC preview?
Multipart MJPEG in an `<img>` works but is inconsistent across WebView2 reloads. CamDesk instead
forwards binary JPEG frames over `/ws/viewer` and paints them with `createImageBitmap` onto a canvas,
keeping only the newest frame if decoding falls behind. The MJPEG endpoint remains available for
external consumers that prefer it.

## Getting started

### Prerequisites
- Windows 10 19041+ / Windows 11 (x64)
- Node.js 20+ and npm
- Rust stable (MSVC toolchain) and the Tauri v2 prerequisites (WebView2 runtime, Visual Studio C++
  build tools)
- Optional: Android platform-tools (`adb`) for USB pairing, FFmpeg for the virtual-camera capture
  test

### Run in development
```powershell
npm install
npm run tauri dev
```
> `npm run dev` alone opens a browser preview with an in-memory mock backend (useful for UI work).

### Build
```powershell
npm run tauri build
```
Outputs:
- `src-tauri\target\release\camdesk.exe`
- `src-tauri\target\release\bundle\nsis\CamDesk_1.0.0_x64-setup.exe` (when NSIS bundling succeeds)

### Use it
1. Open CamDesk on the PC and click **Pair your phone**.
2. **Wi-Fi:** scan the QR code with the phone camera. On the first visit, accept the private
   certificate notice (Advanced → Proceed) and allow camera access.
   **USB (Android):** enable USB debugging, plug in, then **Pair phone → USB cable → Connect over
   USB**. CamDesk opens the camera page on the phone automatically.
   **Manual:** copy the phone link and open it in Safari/Chrome on the phone.
3. Tap **Start camera** on the phone. The phone appears in Studio.
4. Adjust lens, resolution, fps, look and framing from **Camera controls**.
5. Click **Go live on PC**. Approve the one-time UAC prompt if the virtual camera is not installed yet.
6. In Zoom/Meet/Teams/OBS/Discord, choose **CamDesk Virtual Camera** as the camera.

## Pairing notes & self-signed TLS

Phone browsers only expose the camera in a secure context. The LAN pairing URL therefore uses HTTPS
with a locally generated, self-signed certificate whose SANs include `localhost`, `127.0.0.1` and the
detected LAN IP. Certificates are reused across launches while the LAN IP stays the same, so the
browser only asks you to proceed once. If your browser will not let you proceed, use the USB tunnel
(`http://localhost`) or check that the phone and PC are on the same network and that no guest Wi-Fi
isolation is blocking peer-to-peer traffic.

`/stream.mjpg?t=TOKEN` is token-protected like every other media endpoint. The pairing token is
regenerated on each app launch and is shown in the UI.

**Firewall:** the first time CamDesk starts, Windows Defender Firewall may ask whether `camdesk.exe`
can accept connections. Allow it on **Private networks** so the phone can reach ports 4747/4748 (or
add an inbound rule for `camdesk.exe` on Private). USB tunneling does not need any inbound firewall
rule. If the PC has multiple network adapters (VPN, Hyper-V, WSL), CamDesk picks the best physical
LAN address; you can verify the active IP in **Pairing → Scan QR** or **Settings → Pairing & local
server**.

## REA analysis of the installed Camo Studio (why CamDesk is shaped this way)

The user asked us to use **REA** and to make something better than the Camo app installed on the PC.
REA was used to inspect the shipped Camo Studio package without executing/decompiling it into new
source. Key evidence from this session:

| Evidence | What it established |
| --- | --- |
| `ev_2b411f29…` / `ev_06d39811…` | WindowsApps package `ReincubateLtd.CamoStudio_2.10.2.0_x64__9bq3v28c93p4r` inventory: 1,055 nodes, 1,004 files, 63 folders. |
| `ev_14edd01c…` | `CamoStudio.dll` is a .NET 10 (IL-only) x64 assembly, version 2.10.2.30078, 5.06 MB, 3,393 types, 25,082 methods. |
| `ev_6c27c80a…` | Managed user-string inventory (2,069 literals) across `CamoStudio.Shared.dll`; feature/localisation keys show the product surface. |
| `ev_cab3565e…` | `CamoStudio.Shared.dll` metadata: 48 manifest resources, 18.49 MB, .NET 10. |
| `ev_2839e4ef…` | Installed `C:\Program Files (x86)\Camo Studio` service/driver layout (`CamoService.exe`, `camodriver`, `vac` audio driver, `VirtualCameraMediaSource.dll`). |

Observed product capabilities from the static resources (not runtime claims):
- Pairing/connection: `CAMOPAIRING_*`, `PAIR_WIRELESS_DEVICE_BUTTON`, `USB_CONNECTION`,
  `WIFI_CONNECTION`, `PAIRED_DEVICES_*`, `QR`-related UI strings.
- Lens + quality: `LENS_GROUP_HEADER_FRONT/BACK`, `RESOLUTION_HD/FHD/2K/4K` (portrait and landscape),
  `FRAME_RATE`, `FPS_STATISTICS_*`.
- Camera adjustments: exposure (auto/semi/manual ISO + shutter), white balance (temperature + tint),
  focus modes (auto, pointed, manual), brightness, contrast, saturation, sharpness, backlight and
  low-light compensation.
- Effects/framing: normal/portrait/privacy blur/chroma-key backgrounds, filters (B&W, 70s analog,
  Blockbuster, Cool, Film print, Pop, Sunkissed, Warm, etc.), overlays/scenes, mirror, zoom/pan,
  tracking/dynamic zoom, presets.
- Output extras: audio effects/EQ/limiter, recording, RTMP streaming, paired devices, profiles.

This context set the target feature bar. CamDesk's implementation choices:
- **Kept and made live:** QR pairing, alternative transports (USB + manual), front/back switch,
  720p→4K and 24/30/60 fps, real-time look/framing controls, presets, virtual camera output.
- **Made more cohesive for the user's request:** true-black OLED surfaces with a green Aurora accent
  (rather than a light/default-heavy desktop chrome), a single Studio workspace where every control
  is live, and a built-in local virtual camera requiring no external service or account.
- **Added practical extras:** automatic ADB USB tunnel + browser launch, self-hosted phone web app
  (no phone-side install), color-graded "looks" that are baked into the frames apps receive,
  compact presets with real settings, instant telemetry, snapshot saving, token-protected endpoints,
  and an open Rust/Tauri codebase.
- **Not attempted / not verified in this build:** AI background segmentation/replacement, noise
  reduction, RTMP streaming, virtual microphone/audio processing, and recording. Camo's bundled
  ML runtimes (`onnxruntime_custom.dll`, OpenVINO, DirectML, OpenCV) show the scale of those features;
  CamDesk deliberately focuses on a reliable, local camera pipeline instead.

Camo's main WinUI window was not reliably accessible for visual capture during this session, so the
UI design follows the user's explicit "dark OLED + green" direction and the feature evidence above
rather than copying pixels. Static inspection does not establish runtime behavior of Camo; those
observations remain static evidence only.

## Verification performed

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` / `npm run build` | Pass |
| `cargo check` in `src-tauri` | Pass, no warnings |
| Rust ignored test `virtual_camera_delivers_frames_to_directshow` | Pass — FFmpeg captures 45 frames from the registered DirectShow filter; mid/late frames contain the synthetic feed |
| Real Tauri app (WebView2 via CDP) + phone client with Chrome fake camera | Pass — QR dialog, live preview canvas (including a 4K60 test), 60 fps + Vivid filter sync, phone→PC and PC→phone lens sync, snapshot saved to `Pictures\CamDesk`, virtual camera on-air, FFmpeg capture from the virtual camera while streaming, stop, disconnect |
| Virtual camera install / uninstall from the Tauri Settings page | Pass — UAC-elevated `regsvr32` registration verified in the registry (driver now resolved from `%APPDATA%\com.camdesk.studio\driver\`) |
| Custom window controls (minimize / maximize / restore) | Pass — verified against the native HWND state via WebView2 CDP |
| HTTPS relay | Pass — `/health` and `/connect` respond over TLS on the LAN address (self-signed cert) |
| ADB | `adb reverse` + `am start` verified on the connected Android emulator |

### Running the virtual camera integration test
With the filter installed (launch CamDesk once and use **Settings → Install virtual camera**):
```powershell
cd src-tauri
cargo test --lib virtual_camera_delivers_frames_to_directshow -- --ignored --nocapture
```
The test starts the shared-memory frame writer, generates synthetic 1280×720 JPEG frames, launches
FFmpeg against `video=CamDesk Virtual Camera`, and asserts a valid MP4 is produced.

## Project structure

```
CAMDESK/
├─ src/                         React 19 + Tailwind v4 frontend
│  ├─ components/ui/            shadcn/ui primitives (button, dialog, tabs, slider, switch, …)
│  ├─ components/               StudioPreview, StreamView, DemoFeed, ControlPanel, ConnectModal, …
│  ├─ pages/                    Studio, Devices, Presets, Settings
│  ├─ hooks/useCamDesk.ts       app store: Tauri IPC + events + optimistic updates
│  └─ lib/                      API bridge, browser mock backend, presets, types, utils
├─ src-tauri/
│  ├─ src/                      Rust backend: lib.rs, server.rs, vcam.rs, adb.rs, state.rs, models.rs
│  ├─ assets/phone/index.html   self-contained phone camera client
│  ├─ resources/                embedded CamDeskVirtualCamera.dll
│  └─ tauri.conf.json           window, bundle, icons, resources
├─ vcam-driver/                 DirectShow filter C++ source, MIT license, build script
├─ docs/screenshots/            README images
└─ components.json              shadcn/ui configuration
```

## Limitations & notes

- **DirectShow virtual camera** is 64-bit Windows only. 32-bit-only legacy apps will not see it.
  Windows Camera (the Store app) may prefer Media Foundation cameras; Zoom, Meet (Chrome/Edge),
  Teams, OBS, Discord, FFmpeg and most desktop capture tools use DirectShow.
- **TLS warning:** the first Wi-Fi connection requires accepting the locally generated certificate.
  USB tunneling (`localhost`) avoids it entirely.
- **4K60 is heavy:** the phone encodes JPEG frames in software. The capture loop and relay apply
  backpressure and drop frames so latency stays low; the telemetry strip shows the real delivered
  fps. 1080p at 30/60 fps is the recommended sweet spot.
- **Torch / advanced camera controls** depend on what the phone browser exposes through
  `MediaTrackCapabilities`; unsupported toggles are disabled cleanly.
- **Public internet:** CamDesk is designed for your LAN or USB. Do not expose its ports to the
  internet; the pairing token is the only access check.

## Credits & licenses

- [UnityCapture](https://github.com/schellingb/UnityCapture) by Bernhard Schelling (MIT) and
  UnityCam by MHD Yamen Saraiji — the DirectShow filter base in `vcam-driver/` (see
  `vcam-driver/LICENSE` and `vcam-driver/README.md`).
- [Tauri](https://tauri.app), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com),
  [shadcn/ui](https://ui.shadcn.com), [Radix UI](https://www.radix-ui.com),
  [Geist](https://vercel.com/font), [lucide](https://lucide.dev), [qrcode.react](https://github.com/zpao/qrcode.react),
  [axum](https://github.com/tokio-rs/axum), [rcgen](https://github.com/rustls/rcgen).
- Camo Studio is a trademark of Reincubate Ltd. CamDesk is an independent project and is not
  affiliated with or endorsed by Reincubate; the installed app was inspected only as a product
  benchmark at the user's request.
