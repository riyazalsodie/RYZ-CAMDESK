use serde::{Deserialize, Serialize};

fn default_aspect_mode() -> String {
    "raw".into()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CameraSettings {
    pub facing: String,
    pub resolution: String,
    pub fps: u32,
    #[serde(default = "default_aspect_mode")]
    pub aspect_mode: String,
    pub mirror: bool,
    pub zoom: f32,
    pub filter: String,
    pub brightness: f32,
    pub contrast: f32,
    pub saturation: f32,
    pub jpeg_quality: f32,
    pub torch: bool,
    pub grid: bool,
    pub paused: bool,
    pub preset_id: Option<String>,
}

impl Default for CameraSettings {
    fn default() -> Self {
        Self {
            facing: "front".into(),
            resolution: "1080p".into(),
            fps: 30,
            aspect_mode: "raw".into(),
            mirror: true,
            zoom: 1.0,
            filter: "none".into(),
            brightness: 1.0,
            contrast: 1.0,
            saturation: 1.0,
            jpeg_quality: 0.84,
            torch: false,
            grid: false,
            paused: false,
            preset_id: Some("quickcall".into()),
        }
    }
}

impl CameraSettings {
    pub fn sanitize(&mut self) {
        if self.facing != "front" && self.facing != "back" {
            self.facing = "front".into();
        }
        if !matches!(self.resolution.as_str(), "720p" | "1080p" | "1440p" | "4k" | "max") {
            self.resolution = "1080p".into();
        }
        if !matches!(self.fps, 24 | 30 | 60 | 120) {
            self.fps = 30;
        }
        if self.aspect_mode != "raw" && self.aspect_mode != "16:9" {
            self.aspect_mode = "raw".into();
        }
        if !matches!(
            self.filter.as_str(),
            "none" | "natural" | "warm" | "cool" | "mono" | "vivid" | "cinematic"
        ) {
            self.filter = "none".into();
        }
        self.zoom = self.zoom.clamp(1.0, 3.0);
        self.brightness = self.brightness.clamp(0.7, 1.3);
        self.contrast = self.contrast.clamp(0.75, 1.3);
        self.saturation = self.saturation.clamp(0.5, 1.5);
        self.jpeg_quality = self.jpeg_quality.clamp(0.55, 0.96);
        if self.facing == "front" {
            self.torch = false;
        }
        if let Some(id) = &self.preset_id {
            if id.len() > 48 {
                self.preset_id = None;
            }
        }
    }

    pub fn width(&self) -> u32 {
        match self.resolution.as_str() {
            "720p" => 1280,
            "1440p" => 2560,
            "4k" => 3840,
            "max" => 7680,
            _ => 1920,
        }
    }

    pub fn height(&self) -> u32 {
        match self.resolution.as_str() {
            "720p" => 720,
            "1440p" => 1440,
            "4k" => 2160,
            "max" => 4320,
            _ => 1080,
        }
    }

    /// JSON payload sent to the phone camera client.
    pub fn to_phone_json(&self) -> String {
        let mut value = serde_json::to_value(self).unwrap_or_else(|_| serde_json::json!({}));
        if let Some(obj) = value.as_object_mut() {
            obj.insert("type".into(), serde_json::Value::String("settings".into()));
            obj.insert("width".into(), serde_json::Value::from(self.width()));
            obj.insert("height".into(), serde_json::Value::from(self.height()));
        }
        value.to_string()
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LensInfo {
    pub id: String,
    pub label: String,
    pub facing: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceCapabilities {
    pub torch: bool,
    #[serde(default = "default_zoom_min")]
    pub zoom_min: f32,
    #[serde(default = "default_zoom_max")]
    pub zoom_max: f32,
    #[serde(default = "default_max_width")]
    pub max_width: u32,
    #[serde(default = "default_max_height")]
    pub max_height: u32,
    #[serde(default = "default_max_fps")]
    pub max_fps: u32,
    #[serde(default)]
    pub facing_modes: Vec<String>,
    #[serde(default)]
    pub supported_resolutions: Vec<String>,
    #[serde(default)]
    pub supported_fps: Vec<u32>,
    #[serde(default)]
    pub raw_width: u32,
    #[serde(default)]
    pub raw_height: u32,
}

fn default_zoom_min() -> f32 {
    1.0
}
fn default_zoom_max() -> f32 {
    4.0
}
fn default_max_width() -> u32 {
    1920
}
fn default_max_height() -> u32 {
    1080
}
fn default_max_fps() -> u32 {
    60
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceStatus {
    pub connected: bool,
    pub id: String,
    pub name: String,
    pub platform: String,
    pub battery: Option<u8>,
    pub facing: String,
    pub lenses: Vec<LensInfo>,
    pub transport: String,
    pub capabilities: Option<DeviceCapabilities>,
    pub connected_at: Option<u64>,
    pub actual_width: u32,
    pub actual_height: u32,
    pub actual_fps: u32,
}

impl Default for DeviceStatus {
    fn default() -> Self {
        Self {
            connected: false,
            id: String::new(),
            name: String::new(),
            platform: "unknown".into(),
            battery: None,
            facing: "front".into(),
            lenses: Vec::new(),
            transport: "none".into(),
            capabilities: None,
            connected_at: None,
            actual_width: 0,
            actual_height: 0,
            actual_fps: 0,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StreamStats {
    pub fps: f32,
    pub bitrate_kbps: u32,
    pub width: u32,
    pub height: u32,
    pub latency_ms: u32,
    pub frames_total: u64,
    pub bytes_total: u64,
    pub updated_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VirtualCameraStatus {
    pub supported: bool,
    pub installed: bool,
    pub active: bool,
    pub name: String,
    pub dll_path: Option<String>,
    pub note: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfo {
    pub token: String,
    pub pairing_code: String,
    pub lan_ip: String,
    pub http_port: u16,
    pub https_port: u16,
    pub http_base: String,
    pub stream_url: String,
    pub connect_url: String,
    pub usb_url: String,
    pub server_running: bool,
    pub virtual_camera: VirtualCameraStatus,
    pub version: String,
    pub os: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentDevice {
    pub id: String,
    pub name: String,
    pub platform: String,
    pub transport: String,
    pub last_seen: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbDevice {
    pub serial: String,
    pub state: String,
    pub model: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbResult {
    pub ok: bool,
    pub devices: Vec<AdbDevice>,
    pub connected_serials: Vec<String>,
    pub message: String,
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
