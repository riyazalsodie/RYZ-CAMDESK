import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BatteryMedium,
  Camera,
  Check,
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
  ScanFace,
  ShieldCheck,
  Shrink,
  Usb,
  Wifi,
  X,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { DemoFeed } from "@/components/DemoFeed";
import { StreamView } from "@/components/StreamView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { api, isTauri } from "@/lib/api";
import { RESOLUTIONS } from "@/lib/types";
import { buildCssFilter, cn, estimateBitrateKbps, formatTimecode, transportLabel } from "@/lib/utils";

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
  // The browser-only preview has no real phone stream, so it renders the synthetic studio feed.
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
        toast.success("Snapshot captured", {
          description: `Saved ${out.width} × ${out.height} to ${savedPath}`,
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
        toast.success("Snapshot captured", { description: `Saved ${out.width} × ${out.height} to your downloads.` });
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
    <Badge variant="warn" className="h-7 gap-1.5 border-amber-300/20 bg-black/55 px-2.5 text-[10px] tracking-[0.14em] text-amber-200 backdrop-blur-md">
      <Pause className="h-2.5 w-2.5 fill-current" />
      Paused
    </Badge>
  ) : demoFeed && !device.connected ? (
    <Badge variant="secondary" className="h-7 gap-1.5 border-white/10 bg-black/55 px-2.5 text-[10px] tracking-[0.14em] text-white/75 backdrop-blur-md">
      <span className="h-1.5 w-1.5 rounded-full bg-[#b8f35a]" />
      Demo feed
    </Badge>
  ) : (
    <Badge variant="live" className="h-7 gap-1.5 px-2.5 text-[10px] tracking-[0.14em]">
      <span className="relative flex h-1.5 w-1.5">
        <span className="animate-live-ping absolute inset-0 rounded-full bg-[#04130a]" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-[#04130a]" />
      </span>
      Live
    </Badge>
  );

  return (
    <div
      ref={containerRef}
      className={cn(
        "panel relative aspect-video w-full overflow-hidden rounded-[22px] bg-[#020403] transition-shadow duration-500 [&:fullscreen]:aspect-auto [&:fullscreen]:h-screen [&:fullscreen]:w-screen [&:fullscreen]:rounded-none [&:fullscreen]:border-0",
        live
          ? "ring-1 ring-primary/[0.16] shadow-[0_30px_80px_-46px_rgba(0,0,0,0.95),0_0_70px_-30px_rgba(110,242,138,0.4)]"
          : "shadow-[0_30px_80px_-46px_rgba(0,0,0,0.95)]",
      )}
    >
      {!live && <EmptyPreview onOpenConnect={onOpenConnect} onDemo={connectDemoPhone} />}

      {live && (
        <>
          {/* Video layer */}
          <div className="absolute inset-0 overflow-hidden">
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
                <div className="flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-black/50 px-4 py-2 text-xs text-white/70 backdrop-blur-md">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                  Waiting for the first frame…
                </div>
              </div>
            )}

            {/* Cinematic top/bottom scrims */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/65 via-black/20 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

            {/* Grid overlay */}
            {settings.grid && (
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/25 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/25 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/25 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/25 shadow-[0_0_0_1px_rgba(0,0,0,0.25)]" />
              </div>
            )}
          </div>

          {/* Top overlay */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-8 items-center gap-2 rounded-full border border-white/[0.09] bg-black/50 pr-3 pl-2 text-[11.5px] font-medium text-white backdrop-blur-md">
                {device.connected ? (
                  device.transport === "usb" ? (
                    <Usb className="h-3.5 w-3.5 text-primary" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5 text-primary" />
                  )
                ) : (
                  <Radio className="h-3.5 w-3.5 text-[#b8f35a]" />
                )}
                <span className="max-w-[170px] truncate">
                  {device.connected ? device.name : "CamDesk demo signal"}
                </span>
                <span className="h-3 w-px bg-white/15" />
                <span className="flex items-center gap-1 text-white/65">
                  <Camera className="h-3 w-3" />
                  <span className="capitalize">{settings.facing}</span>
                </span>
              </div>
              {settings.grid && (
                <div className="flex h-8 items-center gap-1.5 rounded-full border border-white/[0.09] bg-black/50 px-2.5 text-[10px] font-medium tracking-[0.08em] text-white/65 uppercase backdrop-blur-md">
                  <Grid3X3 className="h-3 w-3 text-primary" />
                  Thirds
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {statusBadge}
              <button
                onClick={() => void updateSettings({ aspectMode: isRaw ? "16:9" : "raw" })}
                className="pointer-events-auto flex h-7 items-center gap-1.5 rounded-full border border-white/[0.12] bg-black/60 px-2.5 text-[10.5px] font-semibold text-white/90 backdrop-blur-md transition-colors hover:border-primary/40 hover:text-primary"
                title="Switch between full uncropped camera (Raw) and 16:9 widescreen crop"
              >
                {isRaw ? (
                  <Maximize2 className="h-3 w-3 text-primary" />
                ) : (
                  <RectangleHorizontal className="h-3 w-3 text-primary" />
                )}
                {isRaw ? "Raw" : "16:9"}
              </button>
              <div className="flex h-7 items-center gap-1.5 rounded-full border border-white/[0.09] bg-black/55 px-2.5 font-mono text-[10.5px] font-medium tracking-tight text-white/85 backdrop-blur-md">
                <span className="text-primary">
                  {effective.width > 0 && effective.height > 0
                    ? `${effective.width}×${effective.height}`
                    : resolution.short}
                </span>
                <span className="text-white/25">·</span>
                <span>{paused ? "--" : hasRealStream ? Math.round(effective.fps) : settings.fps} fps</span>
              </div>
            </div>
          </div>

          {/* Bottom overlay */}
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center gap-2.5 font-mono text-[11px] text-white/70">
                <span className="flex items-center gap-1.5 font-semibold text-white">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      paused ? "bg-amber-300" : "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)]",
                    )}
                  />
                  {formatTimecode(elapsed)}
                </span>
                <span className="text-white/20">|</span>
                <span className="hidden sm:inline">
                  {effective.width}×{effective.height}
                </span>
                <span className="hidden text-white/20 sm:inline">·</span>
                <span className="hidden sm:inline">{paused ? "0.0" : effective.fps.toFixed(0)} fps</span>
                <span className="hidden text-white/20 md:inline">·</span>
                <span className="hidden md:inline">
                  {(effective.bitrate / 1000).toFixed(1)} Mbps
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[10.5px] text-white/50">
                {device.connected ? (
                  <>
                    <span className="flex items-center gap-1">
                      <span className="h-1 w-1 rounded-full bg-primary" />
                      {transportLabel(device.transport)}
                      {!hasRealStream && <span className="text-white/20">· browser preview feed</span>}
                      {device.battery !== null && (
                        <>
                          <span className="text-white/20">·</span>
                          <BatteryMedium className="h-3 w-3" />
                          {device.battery}%
                        </>
                      )}
                    </span>
                    {hasRealStream && (
                      <>
                        <span className="text-white/20">·</span>
                        <span>{effective.latency > 0 ? `${effective.latency} ms` : "measuring latency…"}</span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="h-1 w-1 rounded-full bg-[#b8f35a]" />
                    Simulated studio feed
                    <span className="text-white/20">·</span>
                    <button
                      onClick={() => setDemoFeed(false)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.09] bg-white/[0.055] px-1.5 py-0.5 text-[10px] font-medium text-white/65 transition-colors hover:bg-white/[0.1] hover:text-white"
                    >
                      <X className="h-2.5 w-2.5" />
                      Exit demo
                    </button>
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-2xl border border-white/[0.09] bg-black/55 p-1 backdrop-blur-xl">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ paused: !paused })}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-xl transition-colors",
                      paused
                        ? "bg-amber-400/15 text-amber-200 hover:bg-amber-400/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label={paused ? "Resume feed" : "Pause feed"}
                  >
                    {paused ? <Play className="h-3.5 w-3.5 fill-current" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{paused ? "Resume feed" : "Freeze feed"} · Space</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void handleSnapshot()}
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Capture snapshot"
                  >
                    <Camera className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Capture snapshot · S</TooltipContent>
              </Tooltip>

              <div className="mx-0.5 h-4 w-px bg-white/10" />

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ mirror: !settings.mirror })}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-xl transition-colors",
                      settings.mirror
                        ? "bg-primary/15 text-primary hover:bg-primary/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label="Mirror feed"
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Mirror feed · M</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ grid: !settings.grid })}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-xl transition-colors",
                      settings.grid
                        ? "bg-primary/15 text-primary hover:bg-primary/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label="Toggle composition grid"
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Composition grid · G</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void updateSettings({ aspectMode: isRaw ? "16:9" : "raw" })}
                    className={cn(
                      "flex h-8 items-center gap-1.5 rounded-xl px-2 text-[10.5px] font-semibold transition-colors",
                      isRaw
                        ? "bg-primary/15 text-primary hover:bg-primary/20"
                        : "text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                    aria-label="Toggle Raw or 16:9 framing"
                  >
                    {isRaw ? (
                      <Maximize2 className="h-3.5 w-3.5" />
                    ) : (
                      <RectangleHorizontal className="h-3.5 w-3.5" />
                    )}
                    {isRaw ? "Raw" : "16:9"}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {isRaw ? "Showing full raw frame (click for 16:9 crop)" : "Cropped to 16:9 (click for full raw)"}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void toggleFullscreen()}
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Toggle fullscreen"
                  >
                    {isFullscreen ? <Shrink className="h-3.5 w-3.5" /> : <Expand className="h-3.5 w-3.5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{isFullscreen ? "Exit fullscreen" : "Fullscreen preview"} · F</TooltipContent>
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
    <div className="absolute inset-0 overflow-hidden">
      {/* Atmosphere */}
      <div className="absolute inset-0 bg-[radial-gradient(900px_500px_at_18%_0%,rgba(78,214,118,0.18),transparent_60%),radial-gradient(700px_500px_at_95%_90%,rgba(64,200,170,0.11),transparent_60%),linear-gradient(180deg,#07100b_0%,#040806_55%,#020403_100%)]" />
      <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.35] [mask-image:radial-gradient(ellipse_70%_80%_at_35%_45%,black,transparent_80%)]" />
      <div className="pointer-events-none absolute -top-28 -left-24 h-72 w-72 rounded-full bg-primary/[0.13] blur-[90px]" />
      <div className="pointer-events-none absolute -right-20 -bottom-28 h-80 w-80 rounded-full bg-emerald-400/[0.08] blur-[100px]" />

      <div className="relative flex h-full w-full items-center justify-between gap-4 px-8 py-6 xl:px-10">
        {/* Copy */}
        <div className="z-10 flex max-w-[470px] flex-col items-start">
          <div className="inline-flex h-7 items-center gap-2 rounded-full border border-primary/20 bg-primary/[0.07] px-3 text-[10px] font-semibold tracking-[0.16em] text-primary uppercase backdrop-blur-sm">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
            </span>
            Standby · waiting for camera
          </div>

          <h2 className="mt-4 text-[32px] leading-[1.04] font-semibold tracking-[-0.035em] text-white xl:text-[38px]">
            Your phone is the
            <br />
            <span className="text-gradient-green">best camera</span> you own.
          </h2>

          <p className="mt-3 max-w-[410px] text-[13px] leading-[1.65] text-white/55 xl:text-[13.5px]">
            Pair in seconds over Wi-Fi or USB. Unlock pro controls, 60 fps and 4K — all processed locally,
            never through the cloud.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Button size="lg" onClick={onOpenConnect} className="h-10 rounded-xl px-4 text-[13px]">
              <QrCode className="h-4 w-4" />
              Pair your phone
            </Button>
            <Button
              size="lg"
              variant="secondary"
              onClick={onDemo}
              className="h-10 rounded-xl border-white/[0.08] bg-white/[0.045] px-4 text-[13px] text-white/85 hover:bg-white/[0.08]"
            >
              <Play className="h-3.5 w-3.5 fill-current text-primary" />
              Preview demo feed
            </Button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-white/45">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-primary/80" />
              100% local & private
            </span>
            <span className="flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-primary/80" />
              Wi-Fi & USB ready
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-primary/80" />
              No account needed
            </span>
          </div>
        </div>

        {/* Illustration */}
        <div className="relative hidden h-full w-[39%] shrink-0 items-center justify-center sm:flex lg:flex">
          <div className="pointer-events-none absolute top-1/2 left-1/2 h-[330px] w-[330px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/[0.09]" />
          <div className="pointer-events-none absolute top-1/2 left-1/2 h-[248px] w-[248px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-primary/[0.16]" />
          <div className="pointer-events-none absolute top-1/2 left-1/2 h-[164px] w-[164px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/[0.07] blur-2xl" />
          <svg className="animate-ring-sweep pointer-events-none absolute top-1/2 left-1/2 h-[330px] w-[330px] -translate-x-1/2 -translate-y-1/2" viewBox="0 0 330 330">
            <circle
              cx="165"
              cy="165"
              r="164"
              fill="none"
              stroke="rgba(110,242,138,0.28)"
              strokeWidth="1.5"
              strokeDasharray="26 226"
              strokeLinecap="round"
            />
          </svg>

          {/* Floating chips */}
          <div className="animate-soft-float absolute top-[11%] left-[0%] z-20 flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#0a120d]/90 px-3 py-2 shadow-xl backdrop-blur-md [animation-delay:-1.2s]">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/15">
              <ScanFace className="h-3.5 w-3.5 text-primary" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-white">Auto frame</div>
              <div className="font-mono text-[9px] tracking-tight text-white/40">FACE LOCK · ON</div>
            </div>
          </div>

          <div className="animate-soft-float absolute top-[30%] right-[-4%] z-20 flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#0a120d]/90 px-3 py-2 shadow-xl backdrop-blur-md [animation-delay:-3.4s]">
            <span className="font-mono text-[15px] font-semibold text-[#b8f35a]">60</span>
            <div>
              <div className="text-[10px] font-semibold tracking-wide text-white">FPS</div>
              <div className="text-[9px] text-white/40">buttery smooth</div>
            </div>
          </div>

          <div className="animate-soft-float absolute bottom-[10%] left-[2%] z-20 flex items-center gap-2 rounded-xl border border-white/[0.09] bg-[#0a120d]/90 px-3 py-2 shadow-xl backdrop-blur-md [animation-delay:-2.2s]">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-400/10">
              <Wifi className="h-3.5 w-3.5 text-emerald-300" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-white">18 ms</div>
              <div className="text-[9px] text-white/40">LAN latency</div>
            </div>
          </div>

          {/* Phone */}
          <div className="animate-soft-float relative z-10 h-[286px] w-[148px] rotate-[5deg]">
            <div className="absolute inset-0 rounded-[32px] border border-white/[0.16] bg-gradient-to-b from-[#202b24] via-[#0b120e] to-[#050806] p-[7px] shadow-[0_40px_70px_-24px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.2),0_0_50px_-12px_rgba(110,242,138,0.24)]">
              <div className="relative h-full w-full overflow-hidden rounded-[25px] border border-white/[0.06] bg-[#030705]">
                {/* dynamic island */}
                <div className="absolute top-2 left-1/2 z-20 h-[15px] w-[48px] -translate-x-1/2 rounded-full bg-black" />
                {/* screen backdrop */}
                <div className="absolute inset-0 bg-[radial-gradient(120px_150px_at_50%_38%,rgba(110,242,138,0.24),transparent_70%),radial-gradient(140px_120px_at_80%_95%,rgba(64,210,180,0.15),transparent_70%)]" />
                <div className="dot-grid absolute inset-0 opacity-30 [mask-image:radial-gradient(circle_at_50%_40%,black,transparent_75%)]" />

                {/* top status */}
                <div className="relative z-10 flex items-center justify-between px-3.5 pt-[26px] text-[8px] font-semibold tracking-[0.12em] text-white/55 uppercase">
                  <span>CamDesk</span>
                  <span className="flex items-center gap-1 text-primary">
                    <span className="h-1 w-1 rounded-full bg-primary" />
                    Ready
                  </span>
                </div>

                {/* framing brackets + QR */}
                <div className="absolute top-1/2 left-1/2 flex h-[128px] w-[104px] -translate-x-1/2 -translate-y-[54%] items-center justify-center">
                  <div className="absolute top-0 left-0 h-4 w-4 rounded-tl-md border-t-2 border-l-2 border-primary/85" />
                  <div className="absolute top-0 right-0 h-4 w-4 rounded-tr-md border-t-2 border-r-2 border-primary/85" />
                  <div className="absolute bottom-0 left-0 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-primary/85" />
                  <div className="absolute right-0 bottom-0 h-4 w-4 rounded-br-md border-r-2 border-b-2 border-primary/85" />
                  <div className="flex h-[68px] w-[68px] items-center justify-center rounded-2xl border border-primary/20 bg-black/50 shadow-[0_0_34px_-6px_rgba(110,242,138,0.5)] backdrop-blur-sm">
                    <QrCode className="h-9 w-9 text-primary" strokeWidth={1.5} />
                  </div>
                  <div className="animate-scan-sweep absolute inset-x-1 top-1/2 h-[2px] rounded-full bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_12px_rgba(110,242,138,0.9)]" />
                </div>

                {/* bottom camera controls */}
                <div className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-2.5">
                  <div className="text-[8px] font-medium tracking-[0.12em] text-white/50 uppercase">
                    Scan to start streaming
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/80">
                    <div className="h-[22px] w-[22px] rounded-full bg-primary shadow-[0_0_16px_rgba(110,242,138,0.7)]" />
                  </div>
                </div>
              </div>
            </div>
            {/* side buttons */}
            <div className="absolute top-[74px] -left-[2px] h-7 w-[3px] rounded-l bg-white/15" />
            <div className="absolute top-[108px] -left-[2px] h-10 w-[3px] rounded-l bg-white/15" />
            <div className="absolute top-[92px] -right-[2px] h-12 w-[3px] rounded-r bg-white/15" />
          </div>

          {/* Signal arcs from phone */}
          <svg className="pointer-events-none absolute top-1/2 right-[2%] h-16 w-16 -translate-y-1/2 opacity-70" viewBox="0 0 64 64" fill="none">
            <path d="M10 22c10 5 10 15 0 20" stroke="rgba(110,242,138,0.5)" strokeWidth="2" strokeLinecap="round" />
            <path d="M22 15c17 8 17 26 0 34" stroke="rgba(110,242,138,0.35)" strokeWidth="2" strokeLinecap="round" />
            <path d="M34 8c24 12 24 36 0 48" stroke="rgba(110,242,138,0.2)" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
