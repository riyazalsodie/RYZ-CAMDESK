import {
  APP_VERSION,
  DEFAULT_SETTINGS,
  EMPTY_DEVICE,
  EMPTY_STATS,
  RESOLUTIONS,
  type AdbResult,
  type CameraSettings,
  type DeviceStatus,
  type RecentDevice,
  type SessionInfo,
  type StreamStats,
  type VirtualCameraStatus,
} from "./types";
import { estimateBitrateKbps } from "./utils";

type Listener = (payload: unknown) => void;
const listeners = new Map<string, Set<Listener>>();

function on(event: string, cb: Listener) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event)!.add(cb);
  return () => listeners.get(event)?.delete(cb);
}

function emit(event: string, payload: unknown) {
  listeners.get(event)?.forEach((cb) => cb(payload));
}

const STORAGE = {
  settings: "camdesk.mock.settings",
  recent: "camdesk.mock.recent",
  vcam: "camdesk.mock.vcam",
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

let settings: CameraSettings = loadJson(STORAGE.settings, DEFAULT_SETTINGS);
let device: DeviceStatus = { ...EMPTY_DEVICE };
let stats: StreamStats = { ...EMPTY_STATS };
let recent: RecentDevice[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE.recent) ?? "[]") as RecentDevice[];
  } catch {
    return [];
  }
})();
let vcam: VirtualCameraStatus = {
  supported: true,
  installed: false,
  active: false,
  name: "CamDesk Virtual Camera",
  dllPath: null,
  note: "DirectShow virtual camera for 64-bit desktop apps.",
  ...loadJson(STORAGE.vcam, {} as Partial<VirtualCameraStatus>),
};
let statsTimer: number | null = null;
let frames = 0;
let bytes = 0;
const startedAt = Date.now();

const TOKEN = "K7M4QX";
const LAN_IP = "192.168.1.24";

export const mockSession = (): SessionInfo => ({
  token: TOKEN,
  pairingCode: TOKEN,
  lanIp: LAN_IP,
  httpPort: 4747,
  httpsPort: 4748,
  httpBase: `http://${LAN_IP}:4747`,
  streamUrl: "http://127.0.0.1:4747/stream.mjpg",
  connectUrl: `https://${LAN_IP}:4748/connect?t=${TOKEN}`,
  usbUrl: `http://localhost:4747/connect?t=${TOKEN}`,
  serverRunning: true,
  virtualCamera: vcam,
  version: APP_VERSION,
  os: "win32",
});

function dimensions() {
  const res = RESOLUTIONS[settings.resolution];
  return { width: res.width, height: res.height };
}

function pushStats() {
  if (!device.connected) return;
  const { width, height } = dimensions();
  const fps = settings.paused ? 0 : settings.fps;
  const bitrateKbps = settings.paused
    ? 0
    : estimateBitrateKbps(settings.resolution, settings.fps, settings.jpegQuality);
  const bytesPerSecond = Math.round((bitrateKbps * 1000) / 8);
  frames += fps;
  bytes += bytesPerSecond;
  stats = {
    fps,
    bitrateKbps,
    width,
    height,
    latencyMs: device.transport === "usb" ? 6 : 18,
    framesTotal: frames,
    bytesTotal: bytes,
    updatedAt: Date.now(),
  };
  emit("stream-stats", stats);
}

function startStats() {
  if (statsTimer) window.clearInterval(statsTimer);
  statsTimer = window.setInterval(pushStats, 1000);
  pushStats();
}

function stopStats() {
  if (statsTimer) window.clearInterval(statsTimer);
  statsTimer = null;
  stats = { ...EMPTY_STATS };
  emit("stream-stats", stats);
}

function saveRecent() {
  saveJson(STORAGE.recent, recent);
  emit("recent-devices", recent);
}

function updateVcam(patch: Partial<VirtualCameraStatus>) {
  vcam = { ...vcam, ...patch };
  saveJson(STORAGE.vcam, { installed: vcam.installed, active: vcam.active });
  emit("vcam-status", vcam);
}

function connect(kind: "wifi" | "usb" = "wifi", name = "iPhone 16 Pro") {
  const now = Date.now();
  device = {
    connected: true,
    id: "mock-" + kind,
    name,
    platform: name.toLowerCase().includes("iphone") ? "ios" : "android",
    battery: 86,
    facing: settings.facing,
    lenses: [
      { id: "front-1", label: "Front camera", facing: "front" },
      { id: "back-1", label: "Back camera", facing: "back" },
    ],
    transport: kind,
    capabilities: {
      torch: kind === "wifi",
      zoomMin: 1,
      zoomMax: 4,
      maxWidth: 4032,
      maxHeight: 3024,
      maxFps: 60,
      facingModes: ["user", "environment"],
      supportedResolutions: ["720p", "1080p", "1440p", "4k", "max"],
      supportedFps: [24, 30, 60],
      rawWidth: 4032,
      rawHeight: 3024,
    },
    connectedAt: now,
    actualWidth: dimensions().width,
    actualHeight: dimensions().height,
    actualFps: settings.fps,
  };
  emit("device-status", device);
  recent = [
    { id: device.id, name, platform: device.platform, transport: kind, lastSeen: now },
    ...recent.filter((item) => item.id !== device.id),
  ].slice(0, 5);
  saveRecent();
  startStats();
  return device;
}

function disconnect() {
  if (!device.connected) return;
  recent = recent.map((item) =>
    item.id === device.id ? { ...item, lastSeen: Date.now() } : item,
  );
  saveRecent();
  device = { ...EMPTY_DEVICE };
  emit("device-status", device);
  stopStats();
}

export const mockApi = {
  async getSessionInfo(): Promise<SessionInfo> {
    return mockSession();
  },
  async getSettings(): Promise<CameraSettings> {
    return settings;
  },
  async getDeviceStatus(): Promise<DeviceStatus> {
    return device;
  },
  async getRecentDevices(): Promise<RecentDevice[]> {
    return recent;
  },
  async updateSettings(patch: Partial<CameraSettings>): Promise<CameraSettings> {
    settings = { ...settings, ...patch };
    saveJson(STORAGE.settings, settings);
    emit("settings-changed", settings);
    if (device.connected) {
      const { width, height } = dimensions();
      device = {
        ...device,
        facing: settings.facing,
        actualWidth: width,
        actualHeight: height,
        actualFps: settings.fps,
      };
      emit("device-status", device);
      pushStats();
    }
    return settings;
  },
  async disconnectDevice(): Promise<void> {
    disconnect();
  },
  async openPhoneClient(target: "usb" | "lan" = "usb"): Promise<void> {
    const url = target === "usb" ? mockSession().usbUrl : mockSession().connectUrl;
    window.open(url, "_blank", "noopener,noreferrer");
  },
  async setupAdbReverse(): Promise<AdbResult> {
    await new Promise((resolve) => setTimeout(resolve, 900));
    const result: AdbResult = {
      ok: true,
      devices: [{ serial: "R5CX70DEMO", state: "device", model: "Galaxy S24" }],
      connectedSerials: ["R5CX70DEMO"],
      message: "USB tunnel ready. Opened CamDesk on Galaxy S24.",
    };
    if (!device.connected) {
      window.setTimeout(() => connect("usb", "Galaxy S24"), 600);
    }
    return result;
  },
  async getVirtualCameraStatus(): Promise<VirtualCameraStatus> {
    return vcam;
  },
  async installVirtualCamera(): Promise<VirtualCameraStatus> {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    updateVcam({ installed: true });
    return vcam;
  },
  async uninstallVirtualCamera(): Promise<VirtualCameraStatus> {
    await new Promise((resolve) => setTimeout(resolve, 600));
    updateVcam({ installed: false, active: false });
    return vcam;
  },
  async setVirtualCameraEnabled(enabled: boolean): Promise<VirtualCameraStatus> {
    if (enabled && !vcam.installed) throw new Error("Install the virtual camera first.");
    await new Promise((resolve) => setTimeout(resolve, 250));
    updateVcam({ active: enabled });
    return vcam;
  },
  on,
  connect,
  disconnect,
  uptimeSeconds: () => Math.floor((Date.now() - startedAt) / 1000),
};

declare global {
  interface Window {
    __camdeskMock?: typeof mockApi;
  }
}

if (typeof window !== "undefined") {
  window.__camdeskMock = mockApi;
}
