import {
  ArrowUpRight,
  Briefcase,
  Check,
  Clapperboard,
  Gauge,
  Loader2,
  Mic,
  MonitorUp,
  Moon,
  Phone,
  QrCode,
  Signal,
  Smartphone,
  Sparkles,
  Usb,
  Wifi,
  Zap,
} from "lucide-react";
import { ControlPanel } from "@/components/ControlPanel";
import { StudioPreview } from "@/components/StudioPreview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { isTauri } from "@/lib/api";
import { SCENE_PRESETS } from "@/lib/presets";
import { RESOLUTIONS, type Workspace } from "@/lib/types";
import { cn, estimateBitrateKbps, transportLabel } from "@/lib/utils";

const PRESET_ICONS: Record<string, typeof Phone> = {
  phone: Phone,
  briefcase: Briefcase,
  sparkles: Sparkles,
  clapperboard: Clapperboard,
  moon: Moon,
  mic: Mic,
};

interface StudioPageProps {
  store: CamDeskStore;
  onOpenConnect: () => void;
  onNavigate: (workspace: Workspace) => void;
}

export function StudioPage({ store, onOpenConnect, onNavigate }: StudioPageProps) {
  const {
    session,
    settings,
    device,
    stats,
    demoFeed,
    vcamBusy,
    applyPreset,
    setVirtualCameraEnabled,
  } = store;
  const live = device.connected || demoFeed;
  const paused = settings.paused;
  const vcamActive = Boolean(session?.virtualCamera.active);
  const vcamInstalled = Boolean(session?.virtualCamera.installed);
  const res = RESOLUTIONS[settings.resolution];

  const hasRealStream = device.connected && !demoFeed && isTauri;
  const effective = hasRealStream
    ? {
        fps: paused ? 0 : stats.fps || 0,
        bitrateKbps: paused ? 0 : stats.bitrateKbps || 0,
        latency: stats.latencyMs || 0,
      }
    : {
        fps: paused ? 0 : live ? settings.fps : 0,
        bitrateKbps: paused || !live ? 0 : estimateBitrateKbps(settings.resolution, settings.fps, settings.jpegQuality),
        latency: live ? (device.transport === "usb" ? 6 : 14) : 0,
      };

  const latencyLabel =
    effective.latency === 0 ? "Measuring" : effective.latency <= 22 ? "Excellent" : effective.latency <= 45 ? "Good" : "Fair";

  return (
    <div className="flex h-full min-h-[690px] flex-col px-5 pt-4 pb-4 xl:px-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] text-white">Studio</h1>
            <Badge variant="secondary" className="h-[21px] border-white/[0.07] bg-white/[0.035] px-2 text-[9px] text-white/45">
              Live workspace
            </Badge>
            {vcamActive && (
              <Badge variant="default" className="h-[21px] gap-1.5 px-2 text-[9px]">
                <span className="relative flex h-1 w-1">
                  <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />
                  <span className="relative h-1 w-1 rounded-full bg-primary" />
                </span>
                On air in apps
              </Badge>
            )}
          </div>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Direct your phone camera like a studio camera — lens, quality and look, all in real time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="h-9 px-3.5 text-[12.5px]"
            onClick={() => (device.connected ? onNavigate("devices") : onOpenConnect())}
          >
            {device.connected ? <Smartphone className="h-3.5 w-3.5" /> : <QrCode className="h-3.5 w-3.5" />}
            {device.connected ? "Manage device" : "Pair phone"}
          </Button>

          {vcamActive || device.connected ? (
            <Button
              size="sm"
              disabled={vcamBusy}
              variant={vcamActive ? "secondary" : "default"}
              className={cn(
                "h-9 px-4 text-[12.5px]",
                vcamActive &&
                  "border-primary/30 bg-primary/[0.11] text-primary hover:border-primary/40 hover:bg-primary/[0.16] hover:text-primary",
              )}
              onClick={() => void setVirtualCameraEnabled(!vcamActive)}
            >
              {vcamBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MonitorUp className="h-4 w-4" />}
              {vcamActive ? "On air · Stop virtual camera" : vcamInstalled ? "Go live on PC" : "Go live on PC"}
            </Button>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>
                  <Button size="sm" disabled className="pointer-events-none h-9 px-4 text-[12.5px]">
                    <MonitorUp className="h-4 w-4" />
                    Go live on PC
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Pair a phone to start broadcasting to desktop apps</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Workspace grid */}
      <div className="mt-3.5 grid min-h-0 flex-1 grid-cols-1 items-stretch gap-3.5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_328px]">
        <div className="flex min-w-0 flex-col gap-3">
          <StudioPreview store={store} onOpenConnect={onOpenConnect} />

          {/* Telemetry strip */}
          <div className="panel grid grid-cols-2 divide-white/[0.055] rounded-2xl sm:grid-cols-4 sm:divide-x">
            <MetricCell
              icon={Gauge}
              label="Frame rate"
              value={live ? (paused ? "0" : effective.fps.toFixed(0)) : "--"}
              unit="fps"
              sub={live ? (paused ? "Feed paused" : `${settings.fps} fps target`) : "Awaiting signal"}
              active={live && !paused}
              seed={1}
            />
            <MetricCell
              icon={Zap}
              label="Bitrate"
              value={live ? (paused ? "0.0" : Math.max(0.1, effective.bitrateKbps / 1000).toFixed(1)) : "--"}
              unit="Mbps"
              sub={live ? "Adaptive stream" : "Awaiting signal"}
              active={live && !paused}
              seed={2}
            />
            <MetricCell
              icon={Signal}
              label="Latency"
              value={live && effective.latency > 0 ? effective.latency.toFixed(0) : "--"}
              unit="ms"
              sub={live ? latencyLabel : "Awaiting signal"}
              active={live}
              seed={3}
            />
            <div className="flex items-center gap-3 px-4 py-3">
              <div
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
                  live ? "border-primary/20 bg-primary/[0.09] text-primary" : "border-white/[0.06] bg-white/[0.03] text-white/35",
                )}
              >
                {device.connected ? (
                  device.transport === "usb" ? (
                    <Usb className="h-4 w-4" />
                  ) : (
                    <Wifi className="h-4 w-4" />
                  )
                ) : (
                  <MonitorUp className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[9.5px] font-semibold tracking-[0.15em] text-white/35 uppercase">Output</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-[14px] leading-none font-semibold tracking-tight text-white/90">
                    {device.connected && stats.width > 0 ? `${stats.width}×${stats.height}` : res.short}
                  </span>
                  <span className="text-[10px] text-white/35">
                    · {settings.aspectMode === "16:9" ? "16:9" : "Raw"}
                  </span>
                </div>
                <div className="mt-1 truncate text-[10px] text-white/38">
                  {device.connected
                    ? `${transportLabel(device.transport)} · ${device.name}`
                    : demoFeed
                      ? "Demo signal · local"
                      : "Local · no cloud"}
                </div>
              </div>
            </div>
          </div>

          {/* Scene preset quick strip */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-white/38 uppercase">
                  Scene presets
                </span>
                <span className="text-[10px] text-white/25">One click, fully tuned</span>
              </div>
              <button
                onClick={() => onNavigate("presets")}
                className="group flex items-center gap-1 text-[11px] font-medium text-white/40 transition-colors hover:text-primary"
              >
                Explore all
                <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SCENE_PRESETS.map((preset) => {
                const Icon = PRESET_ICONS[preset.icon] ?? Sparkles;
                const active = settings.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => void applyPreset(preset)}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200",
                      active
                        ? "border-primary/35 bg-primary/[0.075] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_28px_-16px_rgba(110,242,138,0.65)]"
                        : "border-white/[0.06] bg-white/[0.022] hover:border-white/[0.12] hover:bg-white/[0.042]",
                    )}
                  >
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        color: preset.accent,
                        backgroundColor: `${preset.accent}14`,
                        borderColor: `${preset.accent}26`,
                      }}
                    >
                      <Icon className="h-[15px] w-[15px]" strokeWidth={1.9} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={cn("truncate text-[12.5px] font-semibold", active ? "text-white" : "text-white/82")}>
                          {preset.name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] tracking-tight text-white/35">
                        <span>{preset.settings.resolution}</span>
                        <span className="text-white/15">·</span>
                        <span>{preset.settings.fps} fps</span>
                        <span className="text-white/15">·</span>
                        <span>{preset.settings.facing === "front" ? "Front" : "Back"}</span>
                      </div>
                    </div>
                    {active ? (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-[#04130a]">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="shrink-0 font-mono text-[9px] tracking-wider text-primary/70 opacity-0 transition-opacity group-hover:opacity-100">
                        APPLY
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="min-h-0">
          <ControlPanel store={store} />
        </div>
      </div>
    </div>
  );
}

function MetricCell({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  active,
  seed,
}: {
  icon: typeof Gauge;
  label: string;
  value: string;
  unit: string;
  sub: string;
  active: boolean;
  seed: number;
}) {
  const base = [38, 72, 52, 88, 60, 80, 46, 68];
  const heights = base.map((h, i) => 24 + ((h + seed * 19 + i * 13) % 70));
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border",
          active ? "border-primary/20 bg-primary/[0.09] text-primary" : "border-white/[0.06] bg-white/[0.03] text-white/35",
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={1.9} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[9.5px] font-semibold tracking-[0.15em] text-white/35 uppercase">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1">
          <span
            className={cn(
              "font-mono text-[16px] leading-none font-semibold tracking-tight tabular-nums",
              active ? "text-white" : "text-white/35",
            )}
          >
            {value}
          </span>
          <span className="text-[10px] font-medium text-white/35">{unit}</span>
        </div>
        <div className="mt-1 truncate text-[10px] text-white/38">{sub}</div>
      </div>
      <div className="hidden h-6 items-end gap-[2px] xl:flex">
        {heights.map((h, i) => (
          <span
            key={i}
            className={cn("w-[2.5px] rounded-full", active ? "animate-signal-bar bg-primary/70" : "bg-white/10")}
            style={{
              height: `${active ? h : 22}%`,
              animationDelay: `${i * 0.11}s`,
              animationDuration: `${1 + (i % 3) * 0.15}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
