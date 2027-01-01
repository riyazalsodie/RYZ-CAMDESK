import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { mockApi } from "./mock";
import type {
  AdbResult,
  CameraSettings,
  DeviceStatus,
  RecentDevice,
  SessionInfo,
  StreamStats,
  VirtualCameraStatus,
} from "./types";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function call<T>(command: string, args?: Record<string, unknown>, fallback?: () => Promise<T>): Promise<T> {
  if (!isTauri && fallback) return fallback();
  return invoke<T>(command, args);
}

export const api = {
  getSessionInfo: () => call<SessionInfo>("get_session_info", undefined, mockApi.getSessionInfo),
  getSettings: () => call<CameraSettings>("get_settings", undefined, mockApi.getSettings),
  getDeviceStatus: () => call<DeviceStatus>("get_device_status", undefined, mockApi.getDeviceStatus),
  getRecentDevices: () => call<RecentDevice[]>("get_recent_devices", undefined, mockApi.getRecentDevices),
  updateSettings: (patch: Partial<CameraSettings>) =>
    call<CameraSettings>("update_settings", { patch }, () => mockApi.updateSettings(patch)),
  disconnectDevice: () => call<void>("disconnect_device", undefined, mockApi.disconnectDevice),
  saveSnapshot: (data: Uint8Array, filename: string) =>
    call<string>(
      "save_snapshot",
      { data: Array.from(data), filename },
      async () => {
        const url = URL.createObjectURL(new Blob([data.slice().buffer], { type: "image/jpeg" }));
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        return `Downloads\\${filename}`;
      },
    ),
  openPhoneClient: (target: "usb" | "lan" = "usb") =>
    call<void>("open_phone_client", { target }, () => mockApi.openPhoneClient(target)),
  setupAdbReverse: () => call<AdbResult>("setup_adb_reverse", undefined, mockApi.setupAdbReverse),
  getVirtualCameraStatus: () =>
    call<VirtualCameraStatus>("get_virtual_camera_status", undefined, mockApi.getVirtualCameraStatus),
  installVirtualCamera: () =>
    call<VirtualCameraStatus>("install_virtual_camera", undefined, mockApi.installVirtualCamera),
  uninstallVirtualCamera: () =>
    call<VirtualCameraStatus>("uninstall_virtual_camera", undefined, mockApi.uninstallVirtualCamera),
  setVirtualCameraEnabled: (enabled: boolean) =>
    call<VirtualCameraStatus>(
      "set_virtual_camera_enabled",
      { enabled },
      () => mockApi.setVirtualCameraEnabled(enabled),
    ),
};

export function subscribe<T>(event: string, handler: (payload: T) => void): () => void {
  if (!isTauri) return mockApi.on(event, handler as (payload: unknown) => void);
  let unlisten: (() => void) | null = null;
  let cancelled = false;
  listen<T>(event, (e) => handler(e.payload)).then((fn) => {
    if (cancelled) fn();
    else unlisten = fn;
  });
  return () => {
    cancelled = true;
    unlisten?.();
  };
}

export const windowControls = {
  minimize: () => {
    if (isTauri) void getCurrentWindow().minimize();
  },
  toggleMaximize: () => {
    if (isTauri) void getCurrentWindow().toggleMaximize();
  },
  close: () => {
    if (isTauri) void getCurrentWindow().close();
  },
};

export type { StreamStats };
