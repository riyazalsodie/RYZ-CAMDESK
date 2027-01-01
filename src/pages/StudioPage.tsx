import {
  Gauge,
  Loader2,
  MonitorUp,
  QrCode,
  Signal,
  Smartphone,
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
import { RESOLUTIONS, type Workspace } from "@/lib/types";
import { cn, estimateBitrateKbps, transportLabel } from "@/lib/utils";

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
    setVirtualCameraEnabled,
  } = store;
  const live = device.connected || demoFeed;
  const paused = settings.paused;
  const vcamActive = Boolean(session?.virtualCamera.active);
  const res = RESOLUTIONS[settings.resolution] ?? RESOLUTIONS["1080p"];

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
    effective.latency === 0 ? "Measuring" : effective.latency <= 22 ? "Low" : effective.latency <= 45 ? "Good" : "High";

  return (
    <div className="flex h-full min-h-[600px] flex-col px-5 pt-3.5 pb-4">
      {/* Compact page header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.025em] text-white">Studio</h1>
          {vcamActive && (
            <Badge variant="default" className="h-5 gap-1.5 px-2 text-[9.5px]">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              On air
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="h-8 px-3 text-[12px]"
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
                "h-8 px-3.5 text-[12px]",
                vcamActive &&
                  "border-primary/30 bg-primary/10 text-primary hover:border-primary/40 hover:bg-primary/15 hover:text-primary",
              )}
              onClick={() => void setVirtualCameraEnabled(!vcamActive)}
            >
              {vcamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MonitorUp className="h-3.5 w-3.5" />}
              {vcamActive ? "Stop virtual camera" : "Go live on PC"}
            </Button>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>
                  <Button size="sm" disabled className="pointer-events-none h-8 px-3.5 text-[12px]">
                    <MonitorUp className="h-3.5 w-3.5" />
                    Go live on PC
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>Pair a phone to broadcast to desktop apps</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Main two-column workspace */}
      <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 items-stretch gap-3 lg:grid-cols-[minmax(0,1fr)_316px]">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <StudioPreview store={store} onOpenConnect={onOpenConnect} />

          {/* Clean single-row telemetry bar */}
          <div className="panel grid shrink-0 grid-cols-2 divide-white/[0.06] rounded-2xl sm:grid-cols-4 sm:divide-x">
            <MetricCell
              icon={Gauge}
              label="Frame rate"
              value={live ? (paused ? "0" : effective.fps.toFixed(0)) : "—"}
              unit={live ? "fps" : ""}
              sub={live ? (paused ? "Paused" : `Target ${settings.fps} fps`) : "Standby"}
              active={live && !paused}
            />
            <MetricCell
              icon={Zap}
              label="Bitrate"
              value={live ? (paused ? "0.0" : Math.max(0.1, effective.bitrateKbps / 1000).toFixed(1)) : "—"}
              unit={live ? "Mbps" : ""}
              sub={live ? "Live stream" : "Standby"}
              active={live && !paused}
            />
            <MetricCell
              icon={Signal}
              label="Latency"
              value={live && effective.latency > 0 ? effective.latency.toFixed(0) : "—"}
              unit={live && effective.latency > 0 ? "ms" : ""}
              sub={live ? latencyLabel : "Standby"}
              active={live}
            />
            <div className="flex items-center gap-2.5 px-3.5 py-2.5">
              <div
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                  live ? "bg-primary/10 text-primary" : "bg-white/[0.04] text-white/32",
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
                <div className="text-[10px] font-medium text-white/38">Output</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-[13px] leading-none font-semibold text-white/90">
                    {device.connected && stats.width > 0 ? `${stats.width}×${stats.height}` : res.short}
                  </span>
                  <span className="text-[10px] text-white/35">
                    {settings.aspectMode === "16:9" ? "16:9" : "Raw"}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[10px] text-white/36">
                  {device.connected
                    ? `${transportLabel(device.transport)} · ${device.name}`
                    : demoFeed
                      ? "Demo feed"
                      : "Local network"}
                </div>
              </div>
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
}: {
  icon: typeof Gauge;
  label: string;
  value: string;
  unit: string;
  sub: string;
  active: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-2.5">
      <div
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
          active ? "bg-primary/10 text-primary" : "bg-white/[0.04] text-white/32",
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={1.85} />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-medium text-white/38">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1">
          <span
            className={cn(
              "font-mono text-[15px] leading-none font-semibold tracking-tight tabular-nums",
              active ? "text-white" : "text-white/35",
            )}
          >
            {value}
          </span>
          {unit && <span className="text-[10px] text-white/38">{unit}</span>}
        </div>
        <div className="mt-0.5 truncate text-[10px] text-white/36">{sub}</div>
      </div>
    </div>
  );
}
