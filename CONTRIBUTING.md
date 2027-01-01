# Contributing to CamDesk

Thank you for helping improve **CamDesk**! Contributions — bug reports,
device-specific Camera2 fixes, latency improvements, UI polish, documentation,
and tests — are warmly welcome.

## Ground Rules

1. **Keep it local and private.** No accounts, no cloud relays, no analytics, no
   telemetry, and no unrequested background network calls.
2. **Prioritize low latency.** Avoid unbounded frame queues, extra full-frame
   copies, or blocking work on the camera or WebSocket threads.
3. **Preserve backward compatibility.** Settings in
   `%APPDATA%\com.camdesk.studio\settings.json` should deserialize cleanly with
   sensible defaults (`#[serde(default)]`).
4. **No secrets or local artifacts.** Do not commit keystores (`.jks`,
   `.keystore`), APKs (`.apk`), `android/local.properties`, `dist/`, or
   `src-tauri/target/`.
5. **Be respectful.** Participation is governed by our
   [Code of Conduct](CODE_OF_CONDUCT.md).

## Development Setup

### Desktop App (Windows 10/11, x64)
- Node.js 20+ and npm
- Rust stable (MSVC toolchain)
- Visual Studio C++ Build Tools & WebView2 Runtime

```powershell
npm install
npx tsc --noEmit
npm run build
cd src-tauri
cargo check
```

To run the desktop app interactively:

```powershell
npm run tauri dev
```

### Android App (`android/`)
- JDK 17 or 21
- Android SDK (`compileSdk 36`), NDK `28.2.13676358`, CMake `3.22.1`

```powershell
cd android
.\gradlew.bat testDebugUnitTest assembleDebug
```

### DirectShow Virtual Camera (`vcam-driver/`)
The compiled 64-bit DLL is embedded from `src-tauri/resources/CamDeskVirtualCamera.dll`.
If you change C++ filter code under `vcam-driver/`, rebuild with
`vcam-driver/build.ps1` and verify with the ignored Rust integration test:

```powershell
cd src-tauri
cargo test --lib virtual_camera_delivers_frames_to_directshow -- --ignored --nocapture
```

## Project Layout

| Area | Location |
| --- | --- |
| React 19 + Tailwind v4 + shadcn/ui desktop UI | `src/` |
| Tauri v2 backend, axum relay, TLS, ADB, virtual camera writer | `src-tauri/src/` |
| Embedded zero-install phone web client | `src-tauri/assets/phone/index.html` |
| Native Android Camera2 + Compose app | `android/app/src/main/kotlin/com/camdesk/camera/` |
| Native C++ YUV processor (`libcamdesk_native.so`) | `android/app/src/main/cpp/` |
| Android unit tests | `android/app/src/test/` |
| 64-bit DirectShow filter source (MIT, UnityCapture base) | `vcam-driver/` |
| Issue/PR templates & CI workflow | `.github/` |

## Submitting Changes

1. Branch from `main` using a clear name (e.g., `fix/vivo-60fps-capture` or
   `feat/raw-framing-toggle`).
2. Keep pull requests focused and explain how you tested them — especially
   Windows version, Android phone model/OS, transport (Wi-Fi vs USB), and
   resolution/fps for camera or streaming changes.
3. Ensure the following pass with no new errors:
   - `npx tsc --noEmit` and `npm run build`
   - `cargo check` in `src-tauri/`
   - `.\gradlew.bat testDebugUnitTest` in `android/` (for Android changes)

## Security Issues

Please do **not** open a public issue for security vulnerabilities. Follow
[SECURITY.md](SECURITY.md) instead.

