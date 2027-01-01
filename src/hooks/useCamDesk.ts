import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api, isTauri, subscribe } from "@/lib/api";
import { mockApi } from "@/lib/mock";
import {
  DEFAULT_SETTINGS,
  EMPTY_DEVICE,
  EMPTY_STATS,
  type CameraSettings,
  type DeviceStatus,
  type RecentDevice,
  type ScenePreset,
  type SessionInfo,
  type StreamStats,
  type VirtualCameraStatus,
} from "@/lib/types";
import { transportLabel } from "@/lib/utils";

export interface CamDeskStore {
  ready: boolean;
  error: string | null;
  session: SessionInfo | null;
  settings: CameraSettings;
  device: DeviceStatus;
  stats: StreamStats;
  recent: RecentDevice[];
  elapsed: number;
  demoFeed: boolean;
  vcamBusy: boolean;
  setDemoFeed: (value: boolean) => void;
  refresh: () => Promise<void>;
  updateSettings: (patch: Partial<CameraSettings>, options?: { keepPreset?: boolean }) => Promise<void>;
  applyPreset: (preset: ScenePreset) => Promise<void>;
  resetSettings: () => Promise<void>;
  disconnect: () => Promise<void>;
  installVirtualCamera: () => Promise<void>;
  uninstallVirtualCamera: () => Promise<void>;
  setVirtualCameraEnabled: (enabled: boolean) => Promise<void>;
  connectDemoPhone: () => void;
}

function applyLocalDemoConnection() {
  if (!isTauri) {
    mockApi.connect("wifi", "iPhone 16 Pro");
  }
}

export function useCamDesk(): CamDeskStore {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [settings, setSettings] = useState<CameraSettings>(DEFAULT_SETTINGS);
  const [device, setDevice] = useState<DeviceStatus>(EMPTY_DEVICE);
  const [stats, setStats] = useState<StreamStats>(EMPTY_STATS);
  const [recent, setRecent] = useState<RecentDevice[]>([]);
  const [tick, setTick] = useState(() => Date.now());
  const [demoFeed, setDemoFeedState] = useState(false);
  const [demoStartedAt, setDemoStartedAt] = useState<number | null>(null);
  const [vcamBusy, setVcamBusy] = useState(false);
  const prevConnected = useRef<boolean | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [nextSession, nextSettings, nextDevice, nextRecent] = await Promise.all([
        api.getSessionInfo(),
        api.getSettings(),
        api.getDeviceStatus(),
        api.getRecentDevices(),
      ]);
      setSession(nextSession);
      setSettings(nextSettings);
      setDevice(nextDevice);
      setRecent(nextRecent);
      prevConnected.current = nextDevice.connected;
      setReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const unsubs = [
      subscribe<DeviceStatus>("device-status", (next) => {
        setDevice(next);
        if (prevConnected.current !== null) {
          if (next.connected && !prevConnected.current) {
            setDemoFeedState(false);
            setDemoStartedAt(null);
            toast.success(`${next.name} connected`, {
              description: `Live over ${transportLabel(next.transport)} — your phone is now the camera.`,
            });
          } else if (!next.connected && prevConnected.current) {
            setStats(EMPTY_STATS);
            toast("Phone disconnected", { description: "CamDesk is standing by for the next device." });
          }
        }
        prevConnected.current = next.connected;
      }),
      subscribe<StreamStats>("stream-stats", (next) => setStats(next)),
      subscribe<CameraSettings>("settings-changed", (next) => setSettings(next)),
      subscribe<RecentDevice[]>("recent-devices", (next) => setRecent(next)),
      subscribe<VirtualCameraStatus>("vcam-status", (next) => {
        setSession((prev) => (prev ? { ...prev, virtualCamera: next } : prev));
      }),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const elapsed = useMemo(() => {
    if (device.connected && device.connectedAt) {
      return Math.max(0, Math.floor((tick - device.connectedAt) / 1000));
    }
    if (demoFeed && demoStartedAt) {
      return Math.max(0, Math.floor((tick - demoStartedAt) / 1000));
    }
    return 0;
  }, [device.connected, device.connectedAt, demoFeed, demoStartedAt, tick]);

  const setDemoFeed = useCallback(
    (value: boolean) => {
      if (value) {
        applyLocalDemoConnection();
        setDemoStartedAt(Date.now());
      } else {
        setDemoStartedAt(null);
      }
      setDemoFeedState(value);
    },
    [],
  );

  const updateSettings = useCallback(
    async (patch: Partial<CameraSettings>, options?: { keepPreset?: boolean }) => {
      const hasPreset = Object.prototype.hasOwnProperty.call(patch, "presetId");
      const fullPatch: Partial<CameraSettings> = {
        ...patch,
        ...(hasPreset ? {} : { presetId: options?.keepPreset ? settingsRef.current.presetId : null }),
      };
      setSettings((prev) => ({ ...prev, ...fullPatch }));
      try {
        const next = await api.updateSettings(fullPatch);
        setSettings(next);
      } catch (err) {
        toast.error("Couldn't update camera", { description: err instanceof Error ? err.message : String(err) });
        void refresh();
      }
    },
    [refresh],
  );

  const applyPreset = useCallback(
    async (preset: ScenePreset) => {
      await updateSettings({
        ...preset.settings,
        presetId: preset.id,
        torch: preset.settings.facing === "front" ? false : settingsRef.current.torch,
        paused: false,
      });
      toast.success(`Scene applied — ${preset.name}`, {
        description: preset.tagline,
      });
    },
    [updateSettings],
  );

  const resetSettings = useCallback(async () => {
    await updateSettings({ ...DEFAULT_SETTINGS });
    toast.success("Controls reset to defaults");
  }, [updateSettings]);

  const disconnect = useCallback(async () => {
    try {
      await api.disconnectDevice();
    } catch (err) {
      toast.error("Couldn't disconnect", { description: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  const installVirtualCamera = useCallback(async () => {
    setVcamBusy(true);
    const pending = toast.loading("Installing CamDesk virtual camera…", {
      description: "Windows may ask you to approve the driver registration.",
    });
    try {
      const status = await api.installVirtualCamera();
      setSession((prev) => (prev ? { ...prev, virtualCamera: status } : prev));
      toast.success("Virtual camera installed", {
        description: "CamDesk Virtual Camera is now available to 64-bit desktop apps.",
        id: pending,
      });
    } catch (err) {
      toast.error("Installation failed", {
        description: err instanceof Error ? err.message : String(err),
        id: pending,
      });
    } finally {
      setVcamBusy(false);
    }
  }, []);

  const uninstallVirtualCamera = useCallback(async () => {
    setVcamBusy(true);
    try {
      const status = await api.uninstallVirtualCamera();
      setSession((prev) => (prev ? { ...prev, virtualCamera: status } : prev));
      toast.success("Virtual camera removed");
    } catch (err) {
      toast.error("Uninstall failed", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setVcamBusy(false);
    }
  }, []);

  const setVirtualCameraEnabled = useCallback(
    async (enabled: boolean) => {
      setVcamBusy(true);
      try {
        let current = session?.virtualCamera;
        if (enabled && !current?.installed) {
          const pending = toast.loading("Setting up CamDesk Virtual Camera…", {
            description: "Approve the Windows prompt if it appears.",
          });
          current = await api.installVirtualCamera();
          setSession((prev) => (prev ? { ...prev, virtualCamera: current! } : prev));
          toast.dismiss(pending);
        }
        const status = await api.setVirtualCameraEnabled(enabled);
        setSession((prev) => (prev ? { ...prev, virtualCamera: status } : prev));
        toast.success(enabled ? "Virtual camera is live" : "Virtual camera stopped", {
          description: enabled
            ? "Pick “CamDesk Virtual Camera” in Zoom, Meet, OBS, Teams or Discord."
            : "CamDesk Virtual Camera is now idle.",
        });
      } catch (err) {
        toast.error(enabled ? "Couldn't start virtual camera" : "Couldn't stop virtual camera", {
          description: err instanceof Error ? err.message : String(err),
        });
        try {
          const status = await api.getVirtualCameraStatus();
          setSession((prev) => (prev ? { ...prev, virtualCamera: status } : prev));
        } catch {
          /* ignore */
        }
      } finally {
        setVcamBusy(false);
      }
    },
    [session?.virtualCamera],
  );

  const connectDemoPhone = useCallback(() => {
    if (!isTauri) {
      applyLocalDemoConnection();
    } else {
      setDemoStartedAt(Date.now());
      setDemoFeedState(true);
    }
  }, []);

  return {
    ready,
    error,
    session,
    settings,
    device,
    stats,
    recent,
    elapsed,
    demoFeed,
    vcamBusy,
    setDemoFeed,
    refresh,
    updateSettings,
    applyPreset,
    resetSettings,
    disconnect,
    installVirtualCamera,
    uninstallVirtualCamera,
    setVirtualCameraEnabled,
    connectDemoPhone,
  };
}
