# Privacy Policy

**Effective date:** 2027-01-01  
**Project:** CamDesk (`riyazalsodie/RYZ-CamDesk`)

CamDesk is built on a simple principle: **your camera feed never leaves your own
network.**

## Data We Collect

**None.** CamDesk does not have:

- User accounts or sign-in
- Cloud servers or relay services
- Analytics, crash reporting, or telemetry
- Advertising or tracking SDKs

## How Video & Images Are Handled

- **Live video** travels directly from your phone to your PC over your local
  Wi-Fi network or USB cable (`adb reverse`). Frames are processed in memory
  and passed to the desktop preview and `CamDesk Virtual Camera` without being
  saved to disk.
- **Snapshots** are captured only when you explicitly click the Snapshot button
  (or press `S`) and are saved locally to your PC's `Pictures\CamDesk` folder.

## Data Stored Locally

Everything CamDesk saves stays solely on your own devices:

- **Windows PC** (`%APPDATA%\com.camdesk.studio\`):
  - `settings.json` — camera preferences (lens, framing, resolution, fps, look)
  - `recent.json` — up to 6 recently paired device names and timestamps
  - `cert.pem`, `key.pem`, `cert.ip` — locally generated self-signed TLS cert
    for the optional browser camera client
  - `driver\CamDeskVirtualCamera.dll` — extracted DirectShow filter binary
- **Android App** (`SharedPreferences` under `camdesk_prefs`):
  - Last paired PC IP address, port, and session code (removable via **Remove**
    on the pairing screen or clearing app data)
  - Keep-screen-awake preference

## Android App Permissions

| Permission | Purpose |
| --- | --- |
| `CAMERA` | Capture live video and scan the CamDesk PC pairing QR code. |
| `INTERNET` / `ACCESS_NETWORK_STATE` / `ACCESS_WIFI_STATE` / `CHANGE_WIFI_STATE` | Stream video directly to your PC over local Wi-Fi or USB loopback and hold a low-latency Wi-Fi lock. |
| `WAKE_LOCK` / `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_CAMERA` | Keep streaming smoothly during calls or when screen dim mode is active. |
| `POST_NOTIFICATIONS` | Show the persistent "CamDesk Camera" status notification with a quick Stop button. |

## Third-Party Apps

Once you turn on **CamDesk Virtual Camera**, any desktop app you explicitly
choose to grant camera access (such as Zoom, Google Meet, Microsoft Teams, OBS
Studio, or Discord) receives your live video according to that app's own privacy
policy.

## Contact

For privacy questions, open an issue on
[riyazalsodie/RYZ-CamDesk](https://github.com/riyazalsodie/RYZ-CamDesk/issues) or reach
out via [riyazz.dev](https://riyazz.dev).

