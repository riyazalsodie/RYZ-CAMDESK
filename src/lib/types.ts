export type Workspace = "studio" | "devices" | "presets" | "settings";

export type Facing = "front" | "back";
export type AspectMode = "raw" | "16:9";
export type ResolutionKey = "720p" | "1080p" | "1440p" | "4k" | "max";
export type FilterKey = "none" | "natural" | "warm" | "cool" | "mono" | "vivid" | "cinematic";
export type Transport = "wifi" | "usb" | "none";
export type Platform = "ios" | "android" | "desktop" | "unknown";

export interface CameraSettings {
  facing: Facing;
  resolution: ResolutionKey;
  fps: number;
  aspectMode: AspectMode;
  mirror: boolean;
  zoom: number;
  filter: FilterKey;
  brightness: number;
  contrast: number;
  saturation: number;
  jpegQuality: number;
  torch: boolean;
  grid: boolean;
  paused: boolean;
  presetId: string | null;
}

export interface LensInfo {
  id: string;
  label: string;
  facing: Facing;
}

export interface DeviceCapabilities {
  torch: boolean;
  zoomMin: number;
  zoomMax: number;
  maxWidth: number;
  maxHeight: number;
  maxFps: number;
  facingModes: string[];
  supportedResolutions?: string[];
  supportedFps?: number[];
  rawWidth?: number;
  rawHeight?: number;
}

export interface DeviceStatus {
  connected: boolean;
  id: string;
  name: string;
  platform: Platform;
  battery: number | null;
  facing: Facing;
  lenses: LensInfo[];
  transport: Transport;
  capabilities: DeviceCapabilities | null;
  connectedAt: number | null;
  actualWidth: number;
  actualHeight: number;
  actualFps: number;
}

export interface StreamStats {
  fps: number;
  bitrateKbps: number;
  width: number;
  height: number;
  latencyMs: number;
  framesTotal: number;
  bytesTotal: number;
  updatedAt: number;
}

export interface VirtualCameraStatus {
  supported: boolean;
  installed: boolean;
  active: boolean;
  name: string;
  dllPath: string | null;
  note: string;
}

export interface SessionInfo {
  token: string;
  pairingCode: string;
  lanIp: string;
  httpPort: number;
  httpsPort: number;
  httpBase: string;
  streamUrl: string;
  connectUrl: string;
  usbUrl: string;
  serverRunning: boolean;
  virtualCamera: VirtualCameraStatus;
  version: string;
  os: string;
}

export interface RecentDevice {
  id: string;
  name: string;
  platform: Platform;
  transport: Transport;
  lastSeen: number;
}

export interface AdbDevice {
  serial: string;
  state: string;
  model: string;
}

export interface AdbResult {
  ok: boolean;
  devices: AdbDevice[];
  connectedSerials: string[];
  message: string;
}

export interface ScenePreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  accent: string;
  bestFor: string[];
  settings: Partial<CameraSettings>;
}

export const DEFAULT_SETTINGS: CameraSettings = {
  facing: "front",
  resolution: "1080p",
  fps: 30,
  aspectMode: "raw",
  mirror: true,
  zoom: 1,
  filter: "none",
  brightness: 1,
  contrast: 1,
  saturation: 1,
  jpegQuality: 0.84,
  torch: false,
  grid: false,
  paused: false,
  presetId: "quickcall",
};

export const EMPTY_DEVICE: DeviceStatus = {
  connected: false,
  id: "",
  name: "",
  platform: "unknown",
  battery: null,
  facing: "front",
  lenses: [],
  transport: "none",
  capabilities: null,
  connectedAt: null,
  actualWidth: 0,
  actualHeight: 0,
  actualFps: 0,
};

export const EMPTY_STATS: StreamStats = {
  fps: 0,
  bitrateKbps: 0,
  width: 0,
  height: 0,
  latencyMs: 0,
  framesTotal: 0,
  bytesTotal: 0,
  updatedAt: 0,
};

export const RESOLUTIONS: Record<
  ResolutionKey,
  { label: string; short: string; width: number; height: number; badge?: string; note: string }
> = {
  "720p": { label: "HD", short: "720p", width: 1280, height: 720, note: "1280 × 720", badge: "Light" },
  "1080p": { label: "Full HD", short: "1080p", width: 1920, height: 1080, note: "1920 × 1080", badge: "Balanced" },
  "1440p": { label: "2K QHD", short: "1440p", width: 2560, height: 1440, note: "2560 × 1440", badge: "Sharp" },
  "4k": { label: "4K UHD", short: "4K", width: 3840, height: 2160, note: "3840 × 2160", badge: "Ultra" },
  max: { label: "Sensor Max", short: "MAX", width: 4032, height: 3024, note: "Native max", badge: "Full" },
};

export const FILTER_LABELS: Record<FilterKey, string> = {
  none: "Original",
  natural: "Natural",
  warm: "Golden",
  cool: "Arctic",
  mono: "Mono",
  vivid: "Vivid",
  cinematic: "Cinema",
};

export const STREAM_FILTERS: Record<FilterKey, string> = {
  none: "brightness(1) contrast(1) saturate(1)",
  natural: "brightness(1.02) contrast(1.04) saturate(1.08)",
  warm: "sepia(0.2) saturate(1.18) contrast(1.04) brightness(1.03)",
  cool: "hue-rotate(-8deg) saturate(0.96) brightness(1.04) contrast(1.02)",
  mono: "grayscale(1) contrast(1.1) brightness(1.02)",
  vivid: "saturate(1.38) contrast(1.08) brightness(1.02)",
  cinematic: "contrast(1.16) saturate(0.82) sepia(0.14) brightness(0.98)",
};

export const APP_VERSION = "1.0.0-beta.1";
