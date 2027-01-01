mod adb;
mod models;
mod server;
mod state;
mod vcam;

use std::{
    path::PathBuf,
    sync::{atomic::Ordering, Arc, Mutex},
};

use serde_json::Value;
use tauri::{Manager, State};

use models::{
    AdbResult, CameraSettings, DeviceStatus, RecentDevice, SessionInfo, StreamStats,
    VirtualCameraStatus,
};
use state::{lock, Shared};

pub struct AppState {
    pub shared: Arc<Shared>,
    pub vcam: Mutex<Option<vcam::VcamHandle>>,
}

fn session_info(shared: &Shared) -> SessionInfo {
    SessionInfo {
        token: shared.token.clone(),
        pairing_code: shared.token.clone(),
        lan_ip: shared.lan_ip.clone(),
        http_port: shared.http_port,
        https_port: shared.https_port,
        http_base: shared.http_base.clone(),
        stream_url: shared.stream_url.clone(),
        connect_url: shared.connect_url.clone(),
        usb_url: shared.usb_url.clone(),
        server_running: shared.server_running.load(Ordering::Relaxed),
        virtual_camera: vcam::status(shared.vcam_active.load(Ordering::Relaxed)),
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
    }
}

#[tauri::command]
fn get_session_info(state: State<'_, AppState>) -> SessionInfo {
    session_info(&state.shared)
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> CameraSettings {
    state.shared.current_settings()
}

#[tauri::command]
fn get_device_status(state: State<'_, AppState>) -> DeviceStatus {
    state.shared.device_status()
}

#[tauri::command]
fn get_recent_devices(state: State<'_, AppState>) -> Vec<RecentDevice> {
    lock(&state.shared.recent).clone()
}

#[tauri::command]
fn update_settings(patch: Value, state: State<'_, AppState>) -> Result<CameraSettings, String> {
    let shared = &state.shared;
    let mut merged = serde_json::to_value(shared.current_settings())
        .map_err(|e| format!("Couldn't read settings: {e}"))?;
    if let (Some(target), Some(patch)) = (merged.as_object_mut(), patch.as_object()) {
        for (key, value) in patch {
            if target.contains_key(key) {
                target.insert(key.clone(), value.clone());
            }
        }
    }
    let mut next: CameraSettings =
        serde_json::from_value(merged).map_err(|e| format!("Invalid settings: {e}"))?;
    next.sanitize();
    Ok(shared.apply_settings(next))
}

#[tauri::command]
fn disconnect_device(state: State<'_, AppState>) -> Result<(), String> {
    let shared = &state.shared;
    let removed = { lock(&shared.active).take() };
    if let Some(phone) = removed {
        let _ = phone.tx.send(serde_json::json!({ "type": "disconnect" }).to_string());
        if phone.device.connected {
            shared.reset_stats();
            shared.emit("device-status", DeviceStatus::default());
            shared.emit("stream-stats", StreamStats::default());
        }
    }
    Ok(())
}

fn open_external(url: &str) -> Result<(), String> {
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("Refusing to open an unsupported URL".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(0x0800_0000)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Couldn't open the browser: {e}"))
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Couldn't open the browser: {e}"))
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Couldn't open the browser: {e}"))
    }
}

#[tauri::command]
fn save_snapshot(app: tauri::AppHandle, data: Vec<u8>, filename: String) -> Result<String, String> {
    use tauri::Manager;
    if data.len() < 4 || data.len() > 48 * 1024 * 1024 {
        return Err("Snapshot is empty or too large".to_string());
    }
    if data[0] != 0xFF || data[1] != 0xD8 {
        return Err("Snapshot data is not a valid JPEG image".to_string());
    }
    let base_dir = app
        .path()
        .picture_dir()
        .or_else(|_| app.path().download_dir())
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = base_dir.join("CamDesk");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Couldn't create snapshot folder: {e}"))?;

    let mut safe: String = filename
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        .take(96)
        .collect();
    if safe.is_empty() {
        safe = format!("camdesk-{}.jpg", models::now_ms());
    }
    if !safe.to_ascii_lowercase().ends_with(".jpg") {
        safe.push_str(".jpg");
    }
    let mut path = dir.join(&safe);
    if path.exists() {
        path = dir.join(format!("camdesk-{}.jpg", models::now_ms()));
    }
    std::fs::write(&path, &data).map_err(|e| format!("Couldn't save snapshot: {e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn open_phone_client(target: Option<String>, state: State<'_, AppState>) -> Result<(), String> {
    let shared = &state.shared;
    let url = match target.as_deref() {
        Some("lan") => shared.connect_url.clone(),
        _ => shared.usb_url.clone(),
    };
    open_external(&url)
}

#[tauri::command]
async fn setup_adb_reverse(state: State<'_, AppState>) -> Result<AdbResult, String> {
    Ok(adb::setup_reverse(&state.shared).await)
}

#[tauri::command]
fn get_virtual_camera_status(state: State<'_, AppState>) -> VirtualCameraStatus {
    vcam::status(state.shared.vcam_active.load(Ordering::Relaxed))
}

#[tauri::command]
async fn install_virtual_camera(state: State<'_, AppState>) -> Result<VirtualCameraStatus, String> {
    let shared = state.shared.clone();
    vcam::install(&shared.config_dir).await?;
    let status = vcam::status(shared.vcam_active.load(Ordering::Relaxed));
    shared.emit("vcam-status", status.clone());
    Ok(status)
}

#[tauri::command]
async fn uninstall_virtual_camera(state: State<'_, AppState>) -> Result<VirtualCameraStatus, String> {
    let shared = state.shared.clone();
    let handle = { lock(&state.vcam).take() };
    if let Some(handle) = handle {
        let _ = tauri::async_runtime::spawn_blocking(move || handle.stop()).await;
    }
    shared.vcam_active.store(false, Ordering::Relaxed);
    let _ = vcam::uninstall(&shared.config_dir).await?;
    let status = vcam::status(false);
    shared.emit("vcam-status", status.clone());
    Ok(status)
}

#[tauri::command]
async fn set_virtual_camera_enabled(
    enabled: bool,
    state: State<'_, AppState>,
) -> Result<VirtualCameraStatus, String> {
    let shared = state.shared.clone();
    if enabled {
        let current = vcam::status(false);
        if !current.installed {
            return Err("The virtual camera driver isn't installed yet. Install it first.".to_string());
        }
        let mut slot = lock(&state.vcam);
        if slot.is_none() {
            *slot = Some(vcam::start_writer(shared.clone()));
        }
        shared.vcam_active.store(true, Ordering::Relaxed);
        let status = vcam::status(true);
        drop(slot);
        shared.emit("vcam-status", status.clone());
        Ok(status)
    } else {
        let handle = { lock(&state.vcam).take() };
        if let Some(handle) = handle {
            let _ = tauri::async_runtime::spawn_blocking(move || handle.stop()).await;
        }
        shared.vcam_active.store(false, Ordering::Relaxed);
        let status = vcam::status(false);
        shared.emit("vcam-status", status.clone());
        Ok(status)
    }
}

#[cfg(windows)]
fn apply_rounded_corners(window: &tauri::WebviewWindow) {
    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: isize,
            dw_attribute: u32,
            pv_attribute: *const core::ffi::c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;

    if let Ok(hwnd) = window.hwnd() {
        let preference: u32 = DWMWCP_ROUND;
        unsafe {
            let _ = DwmSetWindowAttribute(
                hwnd.0 as isize,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&preference as *const u32).cast::<core::ffi::c_void>(),
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(windows)]
            if let Some(win) = app.get_webview_window("main") {
                apply_rounded_corners(&win);
            }
            let config_dir: PathBuf = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("camdesk"));
            let _ = std::fs::create_dir_all(&config_dir);

            let settings = state::load_settings(&config_dir);
            let recent = state::load_recent(&config_dir);
            let token = server::generate_token();
            let lan_ip = server::detect_lan_ip();
            let (http_port, https_port) = server::pick_ports();
            let (cert_pem, key_pem) = server::ensure_tls_cert(&config_dir, &lan_ip);
            let https_port = if cert_pem.is_empty() || key_pem.is_empty() {
                0
            } else {
                https_port
            };

            let shared = Shared::new(
                config_dir,
                token,
                lan_ip,
                http_port,
                https_port,
                settings,
                recent,
            );
            shared.attach_app(handle);

            app.manage(AppState {
                shared: shared.clone(),
                vcam: Mutex::new(None),
            });

            server::spawn_servers(shared, cert_pem, key_pem);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_session_info,
            get_settings,
            get_device_status,
            get_recent_devices,
            update_settings,
            disconnect_device,
            save_snapshot,
            open_phone_client,
            setup_adb_reverse,
            get_virtual_camera_status,
            install_virtual_camera,
            uninstall_virtual_camera,
            set_virtual_camera_enabled,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CamDesk");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Stdio;
    use std::time::{Duration, Instant};

    /// End-to-end check of the DirectShow virtual camera pipeline:
    /// synthetic JPEG frames -> shared-memory writer -> registered CamDesk Virtual Camera -> ffmpeg.
    /// Requires the filter DLL to be registered on this Windows machine (run with `--ignored`).
    #[test]
    #[ignore]
    fn virtual_camera_delivers_frames_to_directshow() {
        let dir = std::env::temp_dir().join("camdesk-vcam-test");
        let _ = std::fs::create_dir_all(&dir);
        let shared = Shared::new(
            dir.clone(),
            "TEST01".into(),
            "127.0.0.1".into(),
            4747,
            4748,
            CameraSettings::default(),
            Vec::new(),
        );
        let writer = vcam::start_writer(shared.clone());
        let output = dir.join("capture.mp4");
        let _ = std::fs::remove_file(&output);

        let mut child = std::process::Command::new("ffmpeg")
            .args([
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-f",
                "dshow",
                "-framerate",
                "30",
                "-i",
                "video=CamDesk Virtual Camera",
                "-frames:v",
                "45",
                "-pix_fmt",
                "yuv420p",
            ])
            .arg(&output)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .expect("ffmpeg should be installed for this environment test");

        let start = Instant::now();
        let mut frame_index = 0u32;
        while start.elapsed() < Duration::from_secs(25) {
            if let Ok(Some(_)) = child.try_wait() {
                break;
            }
            let mut image = image::RgbImage::new(1280, 720);
            for (x, y, pixel) in image.enumerate_pixels_mut() {
                let band = ((x / 80 + frame_index) % 2) as u8;
                *pixel = image::Rgb([
                    20 + band * 40,
                    80 + ((y * 160) / 720) as u8,
                    60 + ((x * 120) / 1280) as u8,
                ]);
            }
            let mut jpeg = Vec::new();
            let mut cursor = std::io::Cursor::new(&mut jpeg);
            let mut encoder = image::codecs::jpeg::JpegEncoder::new_with_quality(&mut cursor, 82);
            encoder.encode_image(&image).expect("encode synthetic jpeg");
            shared.record_frame(axum::body::Bytes::from(jpeg));
            frame_index += 1;
            std::thread::sleep(Duration::from_millis(33));
        }

        let status = child.wait().expect("wait for ffmpeg");
        let stderr = child
            .stderr
            .take()
            .map(|mut pipe| {
                use std::io::Read;
                let mut text = String::new();
                let _ = pipe.read_to_string(&mut text);
                text
            })
            .unwrap_or_default();
        writer.stop();

        assert!(
            status.success(),
            "ffmpeg failed to capture from the virtual camera: {stderr}"
        );
        let size = std::fs::metadata(&output).map(|m| m.len()).unwrap_or(0);
        assert!(size > 4_000, "capture output was unexpectedly small ({size} bytes)");
    }
}
