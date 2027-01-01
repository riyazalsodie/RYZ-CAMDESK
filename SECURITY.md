# Security Policy

## Supported Versions

Only the latest public beta release receives security fixes.

| Version | Supported |
| --- | --- |
| `1.0.0-beta.x` | Yes |
| `< 1.0.0-beta.1` | No |

## Reporting a Vulnerability

Please report suspected vulnerabilities privately using GitHub Security
Advisories (**Security → Report a vulnerability** on
[riyazalsodie/RYZ-CamDesk](https://github.com/riyazalsodie/RYZ-CamDesk/security/advisories/new))
and include:

- A concise summary of the issue and potential impact
- Reproduction steps (Windows version, Android model/OS, transport Wi-Fi or USB)
- The affected version or commit hash

Do not disclose exploitable issues in public issues or pull requests.

## Scope

In scope:

- The Rust / Tauri v2 backend and local `axum` relay (`src-tauri/src/`),
  including pairing-token validation, WebSocket handlers (`/ws/phone`,
  `/ws/viewer`), MJPEG stream endpoint (`/stream.mjpg`), and self-signed TLS
  generation (`ensure_tls_cert`)
- ADB USB reverse tunnel handling (`src-tauri/src/adb.rs`)
- Virtual camera DLL extraction, UAC-elevated `regsvr32` registration, and
  shared-memory IPC (`src-tauri/src/vcam.rs`, `vcam-driver/`)
- Snapshot file writing (`save_snapshot`) and URL opening (`open_phone_client`)
- The embedded phone web client (`src-tauri/assets/phone/index.html`)
- The native Android app, QR URL parser, WebSocket client, and C++ JNI processor
  (`android/app/src/main/`)
- The desktop React frontend (`src/`) and build/release workflows (`.github/`)

## Security Design & Limitations

- CamDesk is designed exclusively for **trusted local networks (LAN) or USB
  tunnels**. Do **not** expose ports `4747` or `4748` to the public internet.
- A fresh 6-character pairing token is generated on every app launch and guards
  every media endpoint (`/ws/phone`, `/ws/viewer`, `/stream.mjpg`).
- The native Android app streams over plaintext `ws://` on the local LAN for
  minimal latency; use USB (`adb reverse`) or the HTTPS browser client when you
  prefer encrypted transport over a shared Wi-Fi network.
- Release debug-signed sideload APKs created locally are intended for testing;
  verify downloads come from the official
  [riyazalsodie/RYZ-CamDesk Releases](https://github.com/riyazalsodie/RYZ-CamDesk/releases)
  page.
- This repository contains no accounts, API keys, cloud credentials, or
  telemetry services. If you spot accidental secrets in the tree, please report
  them immediately through a private advisory.

