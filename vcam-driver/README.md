# CamDesk Virtual Camera (DirectShow filter)

This folder contains the native DirectShow virtual camera used by CamDesk. It is a rebranded and
lightly modified fork of [UnityCapture](https://github.com/schellingb/UnityCapture) by Bernhard
Schelling (MIT), which itself builds on UnityCam by MHD Yamen Saraiji.

## What was changed for CamDesk

- Filter name is **CamDesk Virtual Camera** and exposes the new 64-bit COM class
  `{7B4E9A21-3C6D-4F08-9D2A-516E8C44B37F}`.
- Named IPC objects are `CamDesk_Mutx`, `CamDesk_Want`, `CamDesk_Sent` and `CamDesk_Data`
  (device index `0` becomes the NUL terminator, matching the upstream multi-device naming).
- Error/standby overlays show CamDesk messaging instead of Unity messaging.
- The compiled DLL is embedded into the CamDesk executable and extracted to
  `%APPDATA%\com.camdesk.studio\driver\CamDeskVirtualCamera.dll` on first install.
- Only the 64-bit filter is built; it appears to all DirectShow-aware 64-bit desktop apps.

The supplied `CamDeskVirtualCamera.dll` was compiled with MSVC 14.44 (Visual Studio 2022/2026
Build Tools) and the Windows 10/11 SDK 10.0.26100.0.

## Rebuild

Run from a Developer PowerShell / ordinary PowerShell with Visual Studio C++ tools installed:

```powershell
.\build.ps1
```

The script compiles `CamDeskVirtualCamera.cpp` and the vendored DirectShow base classes
(`streams.cpp`) into `CamDeskVirtualCamera.dll` and copies it to `..\src-tauri\resources\`.
Then rebuild CamDesk so the new binary is embedded.

Manual equivalent inside a `vcvars64.bat` prompt:

```bat
cl /nologo /O2 /MT /EHsc- /GL /DWin32 /DNDEBUG /D_WINDOWS /D_USRDLL /D_CRT_SECURE_NO_WARNINGS ^
   /LD CamDeskVirtualCamera.cpp streams.cpp /Fe:CamDeskVirtualCamera.dll ^
   /link /DEF:CamDeskVirtualCamera.def /SUBSYSTEM:WINDOWS /MACHINE:X64 ^
   strmiids.lib ole32.lib oleaut32.lib uuid.lib user32.lib gdi32.lib advapi32.lib quartz.lib winmm.lib
```

## Frame protocol (writer → filter)

CamDesk's Rust backend (`src-tauri/src/vcam.rs`) decodes each JPEG frame from the phone to RGBA8
and writes it into the shared memory buffer while holding `CamDesk_Mutx`:

| Offset | Field | Value written |
| --- | --- | --- |
| 0 | `maxSize` (u32) | published by the filter |
| 4 | `width` (i32) | frame width in pixels |
| 8 | `height` (i32) | frame height in pixels |
| 12 | `stride` (i32) | width in **pixels** (the filter expects RGBA stride in pixels) |
| 16 | `format` (i32) | `0` = RGBA8 |
| 20 | `resizemode` (i32) | `1` = linear resize to the capture format requested by the app |
| 24 | `mirrormode` (i32) | `0` (mirroring, grading and zoom happen on the phone) |
| 28 | `timeout` (i32) | stale-frame threshold hint in ms |
| 32 | pixel data | RGBA8 rows, top to bottom |

After releasing the mutex the writer signals `CamDesk_Sent`. When no phone is connected the
filter draws a green/yellow standby pattern with the text “CamDesk is waiting for a phone to
connect” so consumers never receive uninitialized memory.

## Registration

`regsvr32 /s CamDeskVirtualCamera.dll` registers the filter system-wide (administrator approval
required). CamDesk does this for you via an elevated `regsvr32` call and writes the DLL into its
per-user application data folder. `regsvr32 /s /u CamDeskVirtualCamera.dll` removes it.

## License

MIT — see `LICENSE`. Original copyright notices are preserved in the source headers.
