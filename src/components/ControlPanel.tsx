import { useEffect, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  Copy,
  FlipHorizontal2,
  Grid3X3,
  Loader2,
  Maximize2,
  MonitorUp,
  Palette,
  RectangleHorizontal,
  RotateCcw,
  ScanFace,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import {
  FILTER_LABELS,
  RESOLUTIONS,
  type AspectMode,
  type Facing,
  type FilterKey,
  type ResolutionKey,
} from "@/lib/types";
import { cn, copyText } from "@/lib/utils";

const FILTER_ORDER: FilterKey[] = ["none", "natural", "warm", "cool", "mono", "vivid", "cinematic"];
const RESOLUTION_ORDER: { key: ResolutionKey; label: string }[] = [
  { key: "720p", label: "720p" },
  { key: "1080p", label: "1080p" },
  { key: "1440p", label: "2K" },
  { key: "4k", label: "4K" },
  { key: "max", label: "Max" },
];
const BASE_FPS_OPTIONS = [24, 30, 60, 120];
const STREAM_APPS = ["Zoom", "Google Meet", "OBS Studio", "Teams", "Discord", "Streamlabs"];

const FILTER_SWATCHES: Record<FilterKey, string> = {
  none: "linear-gradient(135deg,#33433a 0%,#141d18 52%,#93a89b 100%)",
  natural: "linear-gradient(135deg,#40614c 0%,#1a2820 52%,#b7d6ab 100%)",
  warm: "linear-gradient(135deg,#8a5529 0%,#3b2616 52%,#f2bd72 100%)",
  cool: "linear-gradient(135deg,#254f73 0%,#122638 52%,#a8daf0 100%)",
  mono: "linear-gradient(135deg,#ececec 0%,#8a8a8a 48%,#1b1b1b 100%)",
  vivid: "linear-gradient(135deg,#16b364 0%,#0d6042 40%,#f4d84c 72%,#ea4c9a 100%)",
  cinematic: "linear-gradient(135deg,#0f4b53 0%,#16251f 52%,#db8e45 100%)",
};

function FieldLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center justify-between">
      <span className="text-[11px] font-medium text-white/55">{children}</span>
      {right}
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onCommit,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (value: number) => void;
  format: (value: number) => string;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] text-white/75">{label}</span>
        <span className="font-mono text-[11px] text-white/55 tabular-nums">{format(draft)}</span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[draft]}
        onValueChange={([next]) => setDraft(next)}
        onValueCommit={([next]) => onCommit(next)}
      />
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  label,
  checked,
  disabled,
  hint,
  onCheckedChange,
}: {
  icon: typeof FlipHorizontal2;
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  onCheckedChange: (value: boolean) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-3 py-2 transition-opacity",
        disabled && "opacity-40",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Icon className={cn("h-3.5 w-3.5 shrink-0", checked && !disabled ? "text-primary" : "text-white/40")} />
        <div className="min-w-0">
          <div className="text-[12.5px] font-medium text-white/85">{label}</div>
          {hint && <div className="truncate text-[10px] text-white/35">{hint}</div>}
        </div>
      </div>
      <Switch checked={checked && !disabled} disabled={disabled} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export function ControlPanel({ store }: { store: CamDeskStore }) {
  const {
    session,
    settings,
    device,
    stats,
    demoFeed,
    vcamBusy,
    updateSettings,
    resetSettings,
    setVirtualCameraEnabled,
    uninstallVirtualCamera,
  } = store;
  const [tab, setTab] = useState("camera");

  const caps = device.connected ? device.capabilities : null;
  const supportedResSet = caps?.supportedResolutions?.length ? new Set(caps.supportedResolutions) : null;
  const supportedFpsSet = caps?.supportedFps?.length ? new Set(caps.supportedFps) : null;
  const show120 = Boolean(caps && (caps.maxFps >= 90 || supportedFpsSet?.has(120)));
  const fpsOptions = show120 ? BASE_FPS_OPTIONS : BASE_FPS_OPTIONS.filter((v) => v !== 120);
  const rawMaxLabel =
    caps?.rawWidth && caps?.rawHeight ? `${caps.rawWidth}×${caps.rawHeight}` : RESOLUTIONS.max.note;

  const vcam = session?.virtualCamera;
  const vcamInstalled = Boolean(vcam?.installed);
  const vcamActive = Boolean(vcam?.active);
  const torchSupported = demoFeed || !device.connected ? true : Boolean(device.capabilities?.torch);
  const torchDisabled = settings.facing === "front" || !torchSupported;
  const lookChanged =
    settings.filter !== "none" ||
    settings.brightness !== 1 ||
    settings.contrast !== 1 ||
    settings.saturation !== 1 ||
    settings.zoom !== 1;

  const copyStreamUrl = async () => {
    if (!session) return;
    const ok = await copyText(`${session.streamUrl}?t=${session.token}`);
    if (ok) toast.success("Stream URL copied");
    else toast.error("Couldn't copy the stream URL");
  };

  return (
    <div className="panel flex h-full min-h-0 flex-col rounded-2xl p-3">
      <div className="flex shrink-0 items-center justify-between px-0.5 pb-2.5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
          <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
          Controls
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => void resetSettings()}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
              aria-label="Reset all controls"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Reset controls</TooltipContent>
        </Tooltip>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="grid w-full shrink-0 grid-cols-3">
          <TabsTrigger value="camera">
            <Camera />
            Camera
          </TabsTrigger>
          <TabsTrigger value="look">
            <Palette />
            Look
          </TabsTrigger>
          <TabsTrigger value="output">
            <MonitorUp />
            Output
          </TabsTrigger>
        </TabsList>

        <ScrollArea className="-mr-1.5 mt-3 min-h-0 flex-1 pr-1.5">
          <div className="pb-1">
            {/* ---------------- CAMERA ---------------- */}
            <TabsContent value="camera" className="mt-0 space-y-4">
              <div>
                <FieldLabel>Lens</FieldLabel>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-black/45 p-1">
                  {(
                    [
                      { id: "front", label: "Front", icon: ScanFace },
                      { id: "back", label: "Back", icon: Camera },
                    ] as { id: Facing; label: string; icon: typeof Camera }[]
                  ).map((lens) => {
                    const active = settings.facing === lens.id;
                    const Icon = lens.icon;
                    return (
                      <button
                        key={lens.id}
                        onClick={() =>
                          void updateSettings({
                            facing: lens.id,
                            torch: lens.id === "front" ? false : settings.torch,
                          })
                        }
                        className={cn(
                          "flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium transition-colors",
                          active
                            ? "bg-primary/14 text-primary"
                            : "text-white/50 hover:bg-white/[0.04] hover:text-white/85",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {lens.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <FieldLabel>Framing</FieldLabel>
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.06] bg-black/45 p-1">
                  {(
                    [
                      { id: "raw", label: "Raw (Full)", icon: Maximize2 },
                      { id: "16:9", label: "16:9 Wide", icon: RectangleHorizontal },
                    ] as { id: AspectMode; label: string; icon: typeof Camera }[]
                  ).map((mode) => {
                    const active = settings.aspectMode === mode.id;
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => void updateSettings({ aspectMode: mode.id })}
                        className={cn(
                          "flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12px] font-medium transition-colors",
                          active
                            ? "bg-primary/14 text-primary"
                            : "text-white/50 hover:bg-white/[0.04] hover:text-white/85",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <FieldLabel
                  right={
                    <span className="font-mono text-[10px] text-white/38">
                      {device.connected && stats.width > 0
                        ? `Now ${stats.width}×${stats.height}`
                        : `Max ${rawMaxLabel}`}
                    </span>
                  }
                >
                  Resolution
                </FieldLabel>
                <div className="grid grid-cols-5 gap-1 rounded-xl border border-white/[0.06] bg-black/45 p-1">
                  {RESOLUTION_ORDER.map(({ key, label }) => {
                    const active = settings.resolution === key;
                    const supported = supportedResSet ? supportedResSet.has(key) : true;
                    return (
                      <button
                        key={key}
                        onClick={() => void updateSettings({ resolution: key })}
                        className={cn(
                          "flex h-8 items-center justify-center rounded-lg font-mono text-[11px] font-medium transition-colors",
                          active
                            ? "bg-primary/14 text-primary"
                            : supported
                              ? "text-white/55 hover:bg-white/[0.04] hover:text-white/90"
                              : "text-white/28 hover:bg-white/[0.03] hover:text-white/55",
                        )}
                        title={key === "max" ? rawMaxLabel : RESOLUTIONS[key].note}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <FieldLabel
                  right={
                    <span className="font-mono text-[10px] text-white/38">
                      {device.connected && stats.fps > 0 ? `Now ${Math.round(stats.fps)} fps` : "Target"}
                    </span>
                  }
                >
                  Frame rate
                </FieldLabel>
                <div
                  className={cn(
                    "grid gap-1 rounded-xl border border-white/[0.06] bg-black/45 p-1",
                    show120 ? "grid-cols-4" : "grid-cols-3",
                  )}
                >
                  {fpsOptions.map((fps) => {
                    const active = settings.fps === fps;
                    const supported = supportedFpsSet ? supportedFpsSet.has(fps) : true;
                    return (
                      <button
                        key={fps}
                        onClick={() => void updateSettings({ fps })}
                        className={cn(
                          "flex h-8 items-center justify-center gap-0.5 rounded-lg font-mono text-[11.5px] font-medium transition-colors",
                          active
                            ? "bg-primary/14 text-primary"
                            : supported
                              ? "text-white/55 hover:bg-white/[0.04] hover:text-white/90"
                              : "text-white/28 hover:bg-white/[0.03] hover:text-white/55",
                        )}
                      >
                        {fps}
                        <span className="font-sans text-[9.5px] opacity-65">fps</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="panel-soft divide-y divide-white/[0.05] overflow-hidden rounded-xl">
                <ToggleRow
                  icon={FlipHorizontal2}
                  label="Mirror video"
                  checked={settings.mirror}
                  onCheckedChange={(value) => void updateSettings({ mirror: value })}
                />
                <ToggleRow
                  icon={Zap}
                  label="Flashlight"
                  hint={
                    torchDisabled
                      ? settings.facing === "front"
                        ? "Back camera only"
                        : "Not supported"
                      : undefined
                  }
                  checked={settings.torch && !torchDisabled}
                  disabled={torchDisabled}
                  onCheckedChange={(value) => void updateSettings({ torch: value })}
                />
                <ToggleRow
                  icon={Grid3X3}
                  label="Guide grid"
                  checked={settings.grid}
                  onCheckedChange={(value) => void updateSettings({ grid: value })}
                />
              </div>

              {caps && (
                <p className="px-0.5 text-[10.5px] leading-snug text-white/35">
                  Phone lens reports up to {rawMaxLabel} · {caps.maxFps} fps.
                </p>
              )}
            </TabsContent>

            {/* ---------------- LOOK ---------------- */}
            <TabsContent value="look" className="mt-0 space-y-4">
              <div>
                <FieldLabel
                  right={
                    lookChanged ? (
                      <button
                        onClick={() =>
                          void updateSettings({ filter: "none", brightness: 1, contrast: 1, saturation: 1, zoom: 1 })
                        }
                        className="text-[11px] font-medium text-primary hover:text-[#a5ffb7]"
                      >
                        Reset
                      </button>
                    ) : undefined
                  }
                >
                  Color look
                </FieldLabel>
                <div className="grid grid-cols-4 gap-1.5">
                  {FILTER_ORDER.map((key) => {
                    const active = settings.filter === key;
                    return (
                      <button
                        key={key}
                        onClick={() => void updateSettings({ filter: key })}
                        className={cn(
                          "rounded-xl border p-1 text-left transition-colors",
                          active
                            ? "border-primary/45 bg-primary/[0.08]"
                            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14]",
                        )}
                      >
                        <div
                          className="relative h-6 w-full overflow-hidden rounded-lg"
                          style={{ background: FILTER_SWATCHES[key] }}
                        >
                          {active && (
                            <span className="absolute top-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary text-[#04130a]">
                              <Check className="h-2 w-2" strokeWidth={3.5} />
                            </span>
                          )}
                        </div>
                        <div
                          className={cn(
                            "mt-1 truncate text-center text-[10px] font-medium",
                            active ? "text-white" : "text-white/55",
                          )}
                        >
                          {FILTER_LABELS[key]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="panel-soft space-y-3.5 rounded-xl p-3">
                <SliderRow
                  label="Brightness"
                  value={settings.brightness}
                  min={0.7}
                  max={1.3}
                  step={0.01}
                  onCommit={(value) => void updateSettings({ brightness: value })}
                  format={(value) => `${Math.round(value * 100)}%`}
                />
                <SliderRow
                  label="Contrast"
                  value={settings.contrast}
                  min={0.75}
                  max={1.3}
                  step={0.01}
                  onCommit={(value) => void updateSettings({ contrast: value })}
                  format={(value) => `${Math.round(value * 100)}%`}
                />
                <SliderRow
                  label="Saturation"
                  value={settings.saturation}
                  min={0.5}
                  max={1.5}
                  step={0.01}
                  onCommit={(value) => void updateSettings({ saturation: value })}
                  format={(value) => `${Math.round(value * 100)}%`}
                />
              </div>

              <div className="panel-soft rounded-xl p-3">
                <SliderRow
                  label="Zoom"
                  value={settings.zoom}
                  min={1}
                  max={3}
                  step={0.05}
                  onCommit={(value) => void updateSettings({ zoom: value })}
                  format={(value) => `${value.toFixed(2)}×`}
                />
                <div className="mt-2.5 grid grid-cols-4 gap-1 rounded-lg border border-white/[0.05] bg-black/40 p-0.5">
                  {[1, 1.25, 1.5, 2].map((zoom) => (
                    <button
                      key={zoom}
                      onClick={() => void updateSettings({ zoom })}
                      className={cn(
                        "h-6 rounded-md font-mono text-[10.5px] font-medium transition-colors",
                        Math.abs(settings.zoom - zoom) < 0.025
                          ? "bg-primary/15 text-primary"
                          : "text-white/45 hover:text-white/80",
                      )}
                    >
                      {zoom}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="panel-soft rounded-xl p-3">
                <SliderRow
                  label="JPEG quality"
                  value={Math.round(settings.jpegQuality * 100)}
                  min={55}
                  max={96}
                  step={1}
                  onCommit={(value) => void updateSettings({ jpegQuality: value / 100 })}
                  format={(value) => `${Math.round(value)}%`}
                />
                <p className="mt-2 text-[10.5px] text-white/35">
                  Lower values send lighter frames for smoother Wi-Fi fps.
                </p>
              </div>
            </TabsContent>

            {/* ---------------- OUTPUT ---------------- */}
            <TabsContent value="output" className="mt-0 space-y-4">
              <div
                className={cn(
                  "rounded-2xl border p-3.5",
                  vcamActive ? "border-primary/25 bg-primary/[0.06]" : "border-white/[0.07] bg-white/[0.025]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MonitorUp className={cn("h-4 w-4", vcamActive ? "text-primary" : "text-white/55")} />
                    <span className="text-[13px] font-semibold text-white">Virtual camera</span>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      vcamActive
                        ? "bg-primary/15 text-primary"
                        : vcamInstalled
                          ? "bg-white/[0.06] text-white/55"
                          : "bg-amber-400/12 text-amber-300",
                    )}
                  >
                    {vcamActive ? "On air" : vcamInstalled ? "Ready" : "Setup"}
                  </span>
                </div>

                <p className="mt-2 text-[11.5px] leading-relaxed text-white/48">
                  {vcamActive
                    ? "Select “CamDesk Virtual Camera” in your video app."
                    : vcamInstalled
                      ? "Turn on to send your phone feed to desktop video apps."
                      : "One-time setup installs the 64-bit Windows camera driver."}
                </p>

                <Button
                  disabled={vcamBusy}
                  onClick={() => void setVirtualCameraEnabled(!vcamActive)}
                  variant={vcamActive ? "secondary" : "default"}
                  className={cn(
                    "mt-3 h-9 w-full text-[12.5px]",
                    vcamActive && "border-red-400/20 bg-red-500/10 text-red-200 hover:bg-red-500/15 hover:text-red-100",
                  )}
                >
                  {vcamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MonitorUp className="h-3.5 w-3.5" />}
                  {vcamBusy
                    ? "Working…"
                    : vcamActive
                      ? "Stop virtual camera"
                      : vcamInstalled
                        ? "Start virtual camera"
                        : "Set up & go live"}
                </Button>

                {vcamInstalled && (
                  <button
                    disabled={vcamBusy}
                    onClick={() => void uninstallVirtualCamera()}
                    className="mt-2 w-full text-center text-[10.5px] text-white/32 transition-colors hover:text-red-300 disabled:opacity-40"
                  >
                    Uninstall driver
                  </button>
                )}
              </div>

              <div>
                <FieldLabel>Works with</FieldLabel>
                <div className="flex flex-wrap gap-1.5">
                  {STREAM_APPS.map((name) => (
                    <span
                      key={name}
                      className="rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-1 text-[11px] font-medium text-white/62"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <FieldLabel>Local MJPEG URL</FieldLabel>
                <div className="panel-soft flex items-center gap-2 rounded-xl py-1.5 pr-1 pl-2.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-white/60">
                    {session ? `${session.streamUrl.replace("http://", "")}?t=${session.token}` : "Starting…"}
                  </span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    className="h-7 w-7 shrink-0"
                    onClick={() => void copyStreamUrl()}
                    aria-label="Copy stream URL"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </TabsContent>
          </div>
        </ScrollArea>
      </Tabs>
    </div>
  );
}
