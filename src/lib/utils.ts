import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { RESOLUTIONS, type FilterKey, type ResolutionKey } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTimecode(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const parts = [h, m, sec].map((v) => String(v).padStart(2, "0"));
  return parts.join(":");
}

export function formatRelativeTime(timestampMs: number) {
  const diff = Date.now() - timestampMs;
  if (diff < 45_000) return "Just now";
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString();
}

export function platformLabel(platform: string) {
  switch (platform) {
    case "ios":
      return "iPhone";
    case "android":
      return "Android";
    case "desktop":
      return "Computer";
    default:
      return "Phone";
  }
}

export function transportLabel(transport: string) {
  switch (transport) {
    case "wifi":
      return "Wi-Fi";
    case "usb":
      return "USB cable";
    default:
      return "Offline";
  }
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Rough bandwidth estimate for the adaptive MJPEG relay (kilobits per second). */
export function estimateBitrateKbps(resolution: ResolutionKey, fps: number, jpegQuality: number) {
  const res = RESOLUTIONS[resolution];
  return Math.round((res.width * res.height * 0.022 * jpegQuality * fps * 8) / 1000);
}

export function buildCssFilter(settings: {
  filter: FilterKey;
  brightness: number;
  contrast: number;
  saturation: number;
}) {
  // Composed dynamically on the phone client. This helper is used by the demo feed.
  const filters: Record<string, string> = {
    none: "",
    natural: "contrast(1.04) saturate(1.07) ",
    warm: "sepia(0.18) saturate(1.14) contrast(1.03) ",
    cool: "hue-rotate(-8deg) saturate(0.96) ",
    mono: "grayscale(1) contrast(1.1) ",
    vivid: "saturate(1.32) contrast(1.06) ",
    cinematic: "contrast(1.14) saturate(0.84) sepia(0.12) ",
  };
  return `${filters[settings.filter] ?? ""}brightness(${settings.brightness}) contrast(${settings.contrast}) saturate(${settings.saturation})`;
}
