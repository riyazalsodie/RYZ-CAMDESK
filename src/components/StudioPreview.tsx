import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BatteryMedium,
  Camera,
  Expand,
  FlipHorizontal2,
  Grid3X3,
  Loader2,
  Maximize2,
  Pause,
  Play,
  QrCode,
  Radio,
  RectangleHorizontal,
  ShieldCheck,
  Shrink,
  Usb,
  Wifi,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DemoFeed } from "@/components/DemoFeed";
import { CamDeskMark } from "@/components/Logo";
import { StreamView } from "@/components/StreamView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { api, isTauri } from "@/lib/api";
import { RESOLUTIONS } from "@/lib/types";
import { buildCssFilter, cn, estimateBitrateKbps, formatTimecode } from "@/lib/utils";

interface StudioPreviewProps {
  store: CamDeskStore;
  onOpenConnect: () => void;
}

export function StudioPreview({ store, onOpenConnect }: StudioPreviewProps) {
  const { session, settings, device, stats, elapsed, demoFeed, updateSettings, connectDemoPhone, setDemoFeed } = store;
  const containerRef = useRef<HTMLDivElement>(null);
  const streamCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [liveDims, setLiveDims] = useState<{ width: number; height: number } | null>(null);

  const live = device.connected || demoFeed;
  const paused = settings.paused;
  const isRaw = settings.aspectMode !== "16:9";
  const resolution = RESOLUTIONS[settings.resolution] ?? RESOLUTIONS["1080p"];
  const useSynthetic = demoFeed || !isTauri;
  const hasRealStream = device.connected && !useSynthetic;

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    setHasFirstFrame(false);
    setLiveDims(null);
  }, [device.connectedAt, device.id]);

  const viewerWsUrl = useMemo(() => {
    const base = session?.streamUrl ?? "http://127.0.0.1:4747/stream.mjpg";
    const ws = base.replace(/^http/, "ws").replace("/stream.mjpg", "/ws/viewer");
    return `${ws}?t=${session?.token ?? ""}`;
  }, [session?.streamUrl, session?.token]);

  const effective = useMemo(() => {
    if (hasRealStream) {
      return {
        fps: paused ? 0 : stats.fps || 0,
        bitrate: paused ? 0 : stats.bitrateKbps || 0,
        width: liveDims?.width || stats.width || resolution.width,
        height: liveDims?.height || stats.height || resolution.height,
        latency: stats.latencyMs || 0,
      };
    }
    return {
      fps: paused ? 0 : settings.fps,
      bitrate: paused ? 0 : estimateBitrateKbps(settings.resolution, settings.fps, settings.jpegQuality),
      width: resolution.width,
      height: resolution.height,
      latency: 12,
    };
  }, [hasRealStream, paused, stats, liveDims, resolution, settings]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      toast.error("Fullscreen isn't available right now");
    }
  }, []);

  const handleSnapshot = useCallback(async () => {
    try {
      const out = document.createElement("canvas");
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable");

      if (useSynthetic) {
        const source = containerRef.current?.querySelector<HTMLCanvasElement>("[data-demo-canvas]");
        if (!source) throw new Error("Demo feed is not ready");
        out.width = source.width;
        out.height = source.height;
        ctx.save();
        ctx.filter = buildCssFilter(settings);
        ctx.translate(out.width / 2, out.height / 2);
        ctx.scale(settings.mirror ? -settings.zoom : settings.zoom, settings.zoom);
        ctx.drawImage(source, -out.width / 2, -out.height / 2, out.width, out.height);
        ctx.restore();
      } else {
        const source = streamCanvasRef.current;
        if (!source || !source.width || !hasFirstFrame) throw new Error("No video frame has arrived yet");
        out.width = source.width;
        out.height = source.height;
        ctx.drawImage(source, 0, 0, out.width, out.height);
      }

      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.94));
      if (!blob) throw new Error("Could not encode the frame");
      const filename = `camdesk-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.jpg`;
      if (isTauri) {
        const savedPath = await api.saveSnapshot(new Uint8Array(await blob.arrayBuffer()), filename);
        toast.success("Snapshot saved", {
          description: `${out.width} × ${out.height} · ${savedPath}`,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 6000);
        toast.success("Snapshot saved", { description: `${out.width} × ${out.height} downloaded.` });
      }
    } catch (err) {
      toast.error("Couldn't capture snapshot", {
        description: err instanceof Error ? err.message : "Try again once the camera feed is live.",
      });
    }
  }, [useSynthetic, settings, hasFirstFrame]);

  useEffect(() => {
    if (!live) return;
    const handler = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (event.code === "Space") {
        event.preventDefault();
        void updateSettings({ paused: !settings.paused });
      } else if (key === "m") {
        void updateSettings({ mirror: !settings.mirror });
      } else if (key === "g") {
        void updateSettings({ grid: !settings.grid });
      } else if (key === "s") {
        event.preventDefault();
        void handleSnapshot();
      } else if (key === "f") {
        event.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [live, settings.paused, settings.mirror, settings.grid, updateSettings, handleSnapshot, toggleFullscreen]);

  const statusBadge = paused ? (
    <Badge variant="warn" className="h-6 gap-1.5 border-amber-300/20 bg-black/60 px-2 text-[9.5px] text-amber-200 backdrop-blur-md">
      <Pause className="h-2.5 w-2.5 fill-current" />
      Paused
    </Badge>
  ) : demoFeed && !device.connected ? (
    <Badge variant="secondary" className="h-6 gap-1.5 border-white/10 bg-black/60 px-2 text-[9.5px] text-white/75 backdrop-blur-md">
      <span className="h-1.5 w-1.5 rounded-full bg-[#b8f35a]" />
      Demo
    </Badge>
  ) : (
    <Badge variant="live" className="h-6 gap-1.5 px-2 text-[9.5px]">
      <span className="h-1.5 w-1.5 rounded-full bg-[#04130a]" />
      Live
    </Badge>
  );

  return (
    <div
      ref={containerRef}
      className={cn(
        "panel relative min-h-[360px] w-full flex-1 overflow-hidden rounded-2xl bg-[#020403] [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:rounded-none [&:fullscreen]:border-0",
        live && "ring-1 ring-primary/[0.12]",
      )}
    >
      {!live && <EmptyPreview onOpenConnect={onOpenConnect} onDemo={connectDemoPhone} />}

      {live && (
        <>
          <div className="absolute inset-0 overflow-hidden bg-[#020403]">
            {hasRealStream ? (
              <StreamView
                key={`${device.connectedAt}-${device.id}`}
                wsUrl={viewerWsUrl}
                canvasRef={streamCanvasRef}
                objectFit={isRaw ? "contain" : "cover"}
                onFrameSize={(width, height) => setLiveDims({ width, height })}
                onFirstFrame={() => setHasFirstFrame(true)}
              />
            ) : (
              <DemoFeed settings={settings} />
            )}

            {hasRealStream && !hasFirstFrame && !paused && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#030605]">
                <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-black/60 px-3.5 py-2 text-[12px] text-white/70 backdrop-blur-md">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  Waiting for first frame…
                </div>
              </div>
            )}

            <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/65 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 to-transparent" />

            {settings.grid && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
              </div>
            )}
          </div>

          {/* Top overlay */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-black/55 px-2.5 py-1 text-[11.5px] font-medium text-white backdrop-blur-md">
              {device.connected ? (
                device.transport === "usb" ? (
                  <Usb className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <Wifi className="h-3.5 w-3.5 text-primary" />
                )
              ) : (
                <Radio className="h-3.5 w-3.5 text-[#b8f35a]" />
              )}
              <span className="max-w-[180px] truncate">{device.connected ? device.name : "Demo signal"}</span>
              <span className="text-white/20">·</span>
              <span className="flex items-center gap-1 text-white/65 capitalize">
                <Camera className="h-3 w-3" />
                {settings.facing}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {statusBadge}
              <div className="flex h-6 items-center gap-1.5 rounded-xl border border-white/[0.09] bg-black/55 px-2.5 font-mono text-[10.5px] font-medium text-white/85 backdrop-blur-md">
                <span className="text-primary">
                  {effective.width > 0 && effective.height > 0
                    ? `${effective.width}×${effective.height}`
                    : resolution.short}
                </span>
                <span className="text-white/25">·</span>
                <span>{paused ? "0" : hasRealStream ? Math.round(effective.fps) : settings.fps} fps</span>
              </div>
            </div>
          </div>

          {/* Bottom overlay */}
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
            <div className="flex items-center gap-2 font-mono text-[11px] text-white/75">
              <span className="flex items-center gap-1.5 font-semibold text-white">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    paused ? "bg-amber-300" : "bg-red-500",
                  )}
                />
                {formatTimecode(elapsed)}
              </span>
              {device.connected && device.battery !== null && (
                <>
                  <span className="text-white/25">·</span>
                  <span className="flex items-center gap-1 text-white/65">
                    <BatteryMedium className="h-3 w-3" />
                    {device.battery}%
                  </span>
                </>
              )}
              {device.connected && hasRealStream && effective.latency > 0 && (
                <>
                  <span className="text-white/25">·</span>
                  <span className="text-white/65">{effective.latency} ms</span>
                </>
              )}
              {!device.connected && (
                <button
                  onClick={() => setDemoFeed(false)}
                  className="ml-1 inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-black/55 px-1.5 py-0.5 font-sans text-[10.5px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-2.5 w-2.5" />
                  Exit demo
                </button>
              )}
            </div>

            <div className="flex items-center gap-0.5 rounded-xl border border-white/[0.1] bg-black/60 p-1 backdrop-blur-xl">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ paused: !paused })}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                      paused
                        ? "bg-amber-400/15 text-amber-200 hover:bg-amber-400/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label={paused ? "Resume feed" : "Pause feed"}
                  >
                    {paused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{paused ? "Resume" : "Pause"} · Space</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void handleSnapshot()}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Capture snapshot"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Snapshot · S</TooltipContent>
              </Tooltip>

              <div className="mx-0.5 h-3.5 w-px bg-white/12" />

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ mirror: !settings.mirror })}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                      settings.mirror
                        ? "bg-primary/15 text-primary hover:bg-primary/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label="Mirror feed"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Mirror · M</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ grid: !settings.grid })}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                      settings.grid
                        ? "bg-primary/15 text-primary hover:bg-primary/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label="Toggle composition grid"
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Grid · G</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ aspectMode: isRaw ? "16:9" : "raw" })}
                    className={cn(
                      "flex h-7 items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold transition-colors",
                      isRaw
                        ? "bg-primary/15 text-primary hover:bg-primary/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label="Toggle Raw or 16:9 framing"
                  >
                    {isRaw ? (
                      <Maximize2 className="h-3 w-3" />
                    ) : (
                      <RectangleHorizontal className="h-3 w-3" />
                    )}
                    {isRaw ? "Raw" : "16:9"}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {isRaw ? "Full uncropped frame (click for 16:9)" : "Cropped to 16:9 (click for Raw)"}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void toggleFullscreen()}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Toggle fullscreen"
                  >
                    {isFullscreen ? <Shrink className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{isFullscreen ? "Exit fullscreen" : "Fullscreen"} · F</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function EmptyPreview({ onOpenConnect, onDemo }: { onOpenConnect: () => void; onDemo: () => void }) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center px-6 text-center">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_360px_at_50%_40%,rgba(110,242,138,0.09),transparent_70%)]" />

      <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/[0.06]">
        <div className="absolute inset-0 rounded-2xl bg-primary/10 blur-xl" />
        <CamDeskMark size={36} className="relative" />
      </div>

      <h2 className="relative mt-5 text-[24px] leading-tight font-semibold tracking-[-0.025em] text-white">
        Your phone is your PC webcam
      </h2>
      <p className="relative mt-2 max-w-[380px] text-[13px] leading-relaxed text-white/48">
        Scan a QR code or plug in a USB cable to stream directly to Zoom, Meet, OBS, Teams, and Discord.
      </p>

      <div className="relative mt-5 flex flex-wrap items-center justify-center gap-2.5">
        <Button onClick={onOpenConnect} className="h-9 px-4 text-[13px]">
          <QrCode className="h-4 w-4" />
          Pair your phone
        </Button>
        <Button variant="secondary" onClick={onDemo} className="h-9 px-4 text-[13px]">
          <Play className="h-3.5 w-3.5 fill-current text-primary" />
          Preview demo
        </Button>
      </div>

      <div className="relative mt-6 flex flex-wrap items-center justify-center gap-4 text-[11.5px] text-white/38">
        <span className="flex items-center gap-1.5">
          <Wifi className="h-3.5 w-3.5 text-primary/70" />
          Local Wi-Fi
        </span>
        <span className="flex items-center gap-1.5">
          <Usb className="h-3.5 w-3.5 text-primary/70" />
          USB cable
        </span>
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-primary/70" />
          No cloud
        </span>
      </div>
    </div>
  );
}
