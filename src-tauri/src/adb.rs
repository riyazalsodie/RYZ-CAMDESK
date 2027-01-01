use std::path::PathBuf;
use std::process::Stdio;

use tokio::process::Command;

use crate::{
    models::{AdbDevice, AdbResult},
    state::Shared,
};

fn adb_executable() -> String {
    if let Ok(path) = std::env::var("CAMDESK_ADB") {
        if !path.trim().is_empty() {
            return path;
        }
    }
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        candidates.push(PathBuf::from(&local).join("Android/Sdk/platform-tools/adb.exe"));
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        candidates.push(PathBuf::from(&profile).join("AppData/Local/Android/Sdk/platform-tools/adb.exe"));
    }
    if let Ok(sdk) = std::env::var("ANDROID_HOME") {
        candidates.push(PathBuf::from(sdk).join("platform-tools/adb.exe"));
    }
    if let Ok(sdk) = std::env::var("ANDROID_SDK_ROOT") {
        candidates.push(PathBuf::from(sdk).join("platform-tools/adb.exe"));
    }
    for candidate in candidates {
        if candidate.exists() {
            return candidate.to_string_lossy().to_string();
        }
    }
    "adb".to_string()
}

fn command(program: &str, args: &[&str]) -> Command {
    let mut cmd = Command::new(program);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    cmd
}

pub async fn list_devices() -> Result<Vec<AdbDevice>, String> {
    let adb = adb_executable();
    let output = command(&adb, &["devices", "-l"])
        .output()
        .await
        .map_err(|_| "ADB wasn't found on this PC.".to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut devices = Vec::new();
    for line in stdout.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with("List of devices") || line.starts_with('*') {
            continue;
        }
        let mut parts = line.split_whitespace();
        let Some(serial) = parts.next() else { continue };
        let Some(state) = parts.next() else { continue };
        let mut model = String::new();
        for extra in parts {
            if let Some(value) = extra.strip_prefix("model:") {
                model = value.replace('_', " ");
            }
        }
        devices.push(AdbDevice {
            serial: serial.to_string(),
            state: state.to_string(),
            model,
        });
    }
    Ok(devices)
}

pub async fn setup_reverse(shared: &Shared) -> AdbResult {
    let adb = adb_executable();
    let devices = match list_devices().await {
        Ok(devices) => devices,
        Err(err) => {
            return AdbResult {
                ok: false,
                devices: Vec::new(),
                connected_serials: Vec::new(),
                message: format!(
                    "{} Install Android platform-tools (ADB) or use the QR code over Wi-Fi instead.",
                    err
                ),
            };
        }
    };

    let online: Vec<&AdbDevice> = devices.iter().filter(|d| d.state == "device").collect();
    if online.is_empty() {
        let message = if devices.iter().any(|d| d.state == "unauthorized") {
            "Your phone is connected, but USB debugging isn't authorized yet. Unlock it, tap Allow on the prompt, then press Connect over USB again."
        } else if devices.iter().any(|d| d.state == "offline") {
            "Your phone shows as offline. Reconnect the USB cable, unlock the phone, then try again."
        } else {
            "No Android phone detected. Connect it with a USB data cable, unlock it and enable USB debugging in Developer options."
        };
        return AdbResult {
            ok: false,
            devices,
            connected_serials: Vec::new(),
            message: message.to_string(),
        };
    }

    let port = shared.http_port.to_string();
    let mut connected_serials = Vec::new();
    let mut opened = 0usize;
    let mut last_error: Option<String> = None;
    let mut labels = Vec::new();

    for device in &online {
        let reverse = command(
            &adb,
            &["-s", &device.serial, "reverse", &format!("tcp:{}", port), &format!("tcp:{}", port)],
        )
        .output()
        .await;
        match reverse {
            Ok(output) if output.status.success() => {
                connected_serials.push(device.serial.clone());
                labels.push(if device.model.is_empty() {
                    device.serial.clone()
                } else {
                    device.model.clone()
                });
                // Best-effort: open the secure localhost camera page in the phone's browser.
                let launch = command(
                    &adb,
                    &[
                        "-s",
                        &device.serial,
                        "shell",
                        "am",
                        "start",
                        "-a",
                        "android.intent.action.VIEW",
                        "-d",
                        &shared.usb_url,
                    ],
                )
                .output()
                .await;
                if let Ok(output) = launch {
                    if output.status.success() {
                        opened += 1;
                    }
                }
            }
            Ok(output) => {
                let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
                if !stderr.is_empty() {
                    last_error = Some(stderr);
                }
            }
            Err(err) => last_error = Some(err.to_string()),
        }
    }

    if connected_serials.is_empty() {
        return AdbResult {
            ok: false,
            devices,
            connected_serials,
            message: last_error.unwrap_or_else(|| {
                "ADB couldn't open the USB tunnel. Make sure only one phone is connected and try again."
                    .to_string()
            }),
        };
    }

    let names = labels.join(", ");
    let message = if opened > 0 {
        format!("USB tunnel ready for {names}. CamDesk Camera is opening on your phone — allow camera access there.")
    } else {
        format!("USB tunnel ready for {names}. Open CamDesk Camera from the link below on your phone.")
    };

    AdbResult {
        ok: true,
        devices,
        connected_serials,
        message,
    }
}
