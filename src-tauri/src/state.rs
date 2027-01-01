use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering},
        Arc, Mutex, OnceLock,
    },
    time::Instant,
};

use axum::body::Bytes;
use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tokio::sync::{broadcast, mpsc};
use uuid::Uuid;

use crate::models::{
    now_ms, CameraSettings, DeviceStatus, RecentDevice, StreamStats,
};

pub struct ActivePhone {
    pub id: Uuid,
    pub tx: mpsc::UnboundedSender<String>,
    pub device: DeviceStatus,
    pub transport: String,
}

#[derive(Debug)]
pub struct StatsAccumulator {
    pub window_start: Instant,
    pub window_frames: u64,
    pub window_bytes: u64,
    pub total_frames: u64,
    pub total_bytes: u64,
    pub width: u32,
    pub height: u32,
}

impl Default for StatsAccumulator {
    fn default() -> Self {
        Self {
            window_start: Instant::now(),
            window_frames: 0,
            window_bytes: 0,
            total_frames: 0,
            total_bytes: 0,
            width: 0,
            height: 0,
        }
    }
}

pub struct Shared {
    pub token: String,
    pub lan_ip: String,
    pub http_port: u16,
    pub https_port: u16,
    pub http_base: String,
    pub stream_url: String,
    pub connect_url: String,
    pub usb_url: String,
    pub config_dir: PathBuf,
    pub frames_tx: broadcast::Sender<Bytes>,
    pub latest_frame: Mutex<Option<(u64, Bytes)>>,
    pub frame_seq: AtomicU64,
    pub settings: Mutex<CameraSettings>,
    pub active: Mutex<Option<ActivePhone>>,
    pub stats: Mutex<StatsAccumulator>,
    pub latency_ms: AtomicU32,
    pub recent: Mutex<Vec<RecentDevice>>,
    pub vcam_active: AtomicBool,
    pub server_running: AtomicBool,
    pub app: OnceLock<AppHandle>,
}

impl Shared {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        config_dir: PathBuf,
        token: String,
        lan_ip: String,
        http_port: u16,
        https_port: u16,
        settings: CameraSettings,
        recent: Vec<RecentDevice>,
    ) -> Arc<Self> {
        let (frames_tx, _) = broadcast::channel::<Bytes>(4);
        let http_base = format!("http://{}:{}", lan_ip, http_port);
        let stream_url = format!("http://127.0.0.1:{}/stream.mjpg", http_port);
        let usb_url = format!("http://localhost:{}/connect?t={}", http_port, token);
        let connect_url = if https_port > 0 {
            format!("https://{}:{}/connect?t={}", lan_ip, https_port, token)
        } else {
            format!("http://{}:{}/connect?t={}", lan_ip, http_port, token)
        };
        Arc::new(Self {
            token,
            lan_ip,
            http_port,
            https_port,
            http_base,
            stream_url,
            connect_url,
            usb_url,
            config_dir,
            frames_tx,
            latest_frame: Mutex::new(None),
            frame_seq: AtomicU64::new(0),
            settings: Mutex::new(settings),
            active: Mutex::new(None),
            stats: Mutex::new(StatsAccumulator::default()),
            latency_ms: AtomicU32::new(0),
            recent: Mutex::new(recent),
            vcam_active: AtomicBool::new(false),
            server_running: AtomicBool::new(false),
            app: OnceLock::new(),
        })
    }

    pub fn attach_app(&self, handle: AppHandle) {
        let _ = self.app.set(handle);
    }

    pub fn emit<T: Serialize + Clone>(&self, event: &str, payload: T) {
        if let Some(app) = self.app.get() {
            let _ = app.emit(event, payload);
        }
    }

    pub fn current_settings(&self) -> CameraSettings {
        lock(&self.settings).clone()
    }

    pub fn device_status(&self) -> DeviceStatus {
        lock(&self.active)
            .as_ref()
            .map(|phone| phone.device.clone())
            .unwrap_or_default()
    }

    pub fn send_phone(&self, message: String) -> bool {
        let active = lock(&self.active);
        match active.as_ref() {
            Some(phone) => phone.tx.send(message).is_ok(),
            None => false,
        }
    }

    pub fn apply_settings(&self, next: CameraSettings) -> CameraSettings {
        *lock(&self.settings) = next.clone();
        save_settings(&self.config_dir, &next);
        let _ = self.send_phone(next.to_phone_json());
        self.emit("settings-changed", next.clone());
        next
    }

    pub fn add_recent(&self, device: &DeviceStatus) {
        let entry = RecentDevice {
            id: device.id.clone(),
            name: device.name.clone(),
            platform: device.platform.clone(),
            transport: device.transport.clone(),
            last_seen: now_ms(),
        };
        let list = {
            let mut recent = lock(&self.recent);
            recent.retain(|item| !(item.name == entry.name && item.platform == entry.platform));
            recent.insert(0, entry);
            recent.truncate(6);
            recent.clone()
        };
        if let Ok(json) = serde_json::to_string_pretty(&list) {
            let _ = fs::write(self.config_dir.join("recent.json"), json);
        }
        self.emit("recent-devices", list);
    }

    pub fn has_active_phone(&self) -> bool {
        lock(&self.active)
            .as_ref()
            .map(|phone| phone.device.connected)
            .unwrap_or(false)
    }

    /// Store the newest JPEG frame, update counters and fan it out to stream viewers.
    pub fn record_frame(&self, bytes: Bytes) {
        let len = bytes.len() as u64;
        let dims = jpeg_dimensions(&bytes);
        {
            let mut stats = lock(&self.stats);
            stats.window_frames += 1;
            stats.window_bytes += len;
            stats.total_frames += 1;
            stats.total_bytes += len;
            if let Some((w, h)) = dims {
                stats.width = w;
                stats.height = h;
            }
        }
        let seq = self.frame_seq.fetch_add(1, Ordering::Relaxed) + 1;
        *lock(&self.latest_frame) = Some((seq, bytes.clone()));
        let _ = self.frames_tx.send(bytes);
    }

    pub fn take_stats(&self, connected: bool) -> StreamStats {
        if !connected {
            return StreamStats::default();
        }
        let mut acc = lock(&self.stats);
        let now = Instant::now();
        let elapsed = now.duration_since(acc.window_start).as_secs_f32().max(0.05);
        let fps = acc.window_frames as f32 / elapsed;
        let bitrate_kbps = ((acc.window_bytes as f32 * 8.0) / 1000.0 / elapsed).round() as u32;
        acc.window_start = now;
        acc.window_frames = 0;
        acc.window_bytes = 0;
        StreamStats {
            fps: (fps * 10.0).round() / 10.0,
            bitrate_kbps,
            width: acc.width,
            height: acc.height,
            latency_ms: self.latency_ms.load(Ordering::Relaxed),
            frames_total: acc.total_frames,
            bytes_total: acc.total_bytes,
            updated_at: now_ms(),
        }
    }

    pub fn reset_stats(&self) {
        let mut acc = lock(&self.stats);
        *acc = StatsAccumulator::default();
        self.latency_ms.store(0, Ordering::Relaxed);
    }
}

/// Parse the dimensions from a JPEG's SOF marker without decoding the image.
pub fn jpeg_dimensions(data: &[u8]) -> Option<(u32, u32)> {
    if data.len() < 4 || data[0] != 0xFF || data[1] != 0xD8 {
        return None;
    }
    let mut i = 2usize;
    while i + 9 < data.len() {
        if data[i] != 0xFF {
            i += 1;
            continue;
        }
        let mut marker = data[i + 1];
        while marker == 0xFF {
            i += 1;
            if i + 1 >= data.len() {
                return None;
            }
            marker = data[i + 1];
        }
        i += 2;
        if marker == 0xD8 || marker == 0x01 || (0xD0..=0xD7).contains(&marker) {
            continue;
        }
        if marker == 0xD9 || marker == 0xDA {
            break;
        }
        if i + 2 > data.len() {
            break;
        }
        let len = u16::from_be_bytes([data[i], data[i + 1]]) as usize;
        if len < 2 {
            break;
        }
        if matches!(
            marker,
            0xC0 | 0xC1 | 0xC2 | 0xC3 | 0xC5 | 0xC6 | 0xC7 | 0xC9 | 0xCA | 0xCB | 0xCD | 0xCE | 0xCF
        ) && i + 7 < data.len()
        {
            let height = u16::from_be_bytes([data[i + 3], data[i + 4]]) as u32;
            let width = u16::from_be_bytes([data[i + 5], data[i + 6]]) as u32;
            return Some((width, height));
        }
        i += len;
    }
    None
}

pub fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub fn load_settings(config_dir: &PathBuf) -> CameraSettings {
    let mut settings = fs::read_to_string(config_dir.join("settings.json"))
        .ok()
        .and_then(|raw| serde_json::from_str::<CameraSettings>(&raw).ok())
        .unwrap_or_default();
    settings.paused = false;
    settings.torch = false;
    settings.sanitize();
    settings
}

pub fn save_settings(config_dir: &PathBuf, settings: &CameraSettings) {
    if let Ok(json) = serde_json::to_string_pretty(settings) {
        let _ = fs::write(config_dir.join("settings.json"), json);
    }
}

pub fn load_recent(config_dir: &PathBuf) -> Vec<RecentDevice> {
    fs::read_to_string(config_dir.join("recent.json"))
        .ok()
        .and_then(|raw| serde_json::from_str::<Vec<RecentDevice>>(&raw).ok())
        .unwrap_or_default()
}
