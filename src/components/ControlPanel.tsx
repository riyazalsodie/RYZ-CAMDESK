import { useEffect, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FlipHorizontal2,
  Grid3X3,
  Info,
  Loader2,
  Maximize2,
  MonitorUp,
  Palette,
  RectangleHorizontal,
  RotateCcw,
  ScanFace,
  SlidersHorizontal,
  Smartphone,
  Usb,
  Wifi,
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
  type FilterKey,
  type Facing,
  type ResolutionKey,
} from "@/lib/types";
import { cn, copyText, transportLabel } from "@/lib/utils";

const FILTER_ORDER: FilterKey[] = ["none", "natural", "warm", "cool", "mono", "vivid", "cinematic"];
const RESOLUTION_ORDER: ResolutionKey[] = ["720p", "1080p", "1440p", "4k", "max"];
const BASE_FPS_OPTIONS = [
  { value: 24, label: "Cinema" },
  { value: 30, label: "Normal" },
  { value: 60, label: "Smooth" },
  { value: 120, label: "Ultra" },
];

const FILTER_SWATCHES: Record<FilterKey, string> = {
  none: "linear-gradient(135deg,#33433a 0%,#131c17 52%,#93a89b 100%)",
  natural: "linear-gradient(135deg,#40614c 0%,#1a2820 52%,#b7d6ab 100%)",
  warm: "linear-gradient(135deg,#8a5529 0%,#3b2616 52%,#f2bd72 100%)",
  cool: "linear-gradient(135deg,#254f73 0%,#122638 52%,#a8daf0 100%)",
  mono: "linear-gradient(135deg,#ececec 0%,#8a8a8a 48%,#1b1b1b 100%)",
  vivid: "linear-gradient(135deg,#16b364 0%,#0d6042 38%,#f4d84c 70%,#ea4c9a 100%)",
  cinematic: "linear-gradient(135deg,#0f4b53 0%,#16251f 52%,#db8e45 100%)",
};

const STREAM_APPS = [
  { name: "Zoom", tag: "ZM", color: "#2D8CFF" },
  { name: "Google Meet", tag: "GM", color: "#34A853" },
  { name: "OBS Studio", tag: "OB", color: "#F0F0F0" },
  { name: "Microsoft Teams", tag: "MT", color: "#7B83EB" },
  { name: "Discord", tag: "DC", color: "#949CF7" },
  { name: "Streamlabs", tag: "SL", color: "#F59E0B" },
];

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onCommit,
  format,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onCommit: (value: number) => void;
  format: (value: number) => string;
  hint?: string;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-medium text-white/75">{label}</span>
        <span className="rounded-md border border-white/[0.055] bg-black/25 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-white/70 tabular-nums">
          {format(draft)}
        </span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[draft]}
        onValueChange={([next]) => setDraft(next)}
        onValueCommit={([next]) => onCommit(next)}
      />
      {hint && <p className="mt-2 text-[10.5px] leading-snug text-white/32">{hint}</p>}
    </div>
  );
}

function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <span className="text-[10px] font-semibold tracking-[0.16em] text-white/38 uppercase">{children}</span>
      {right}
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  label,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  icon: typeof FlipHorizontal2;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (value: boolean) => void;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-3 py-2.5 transition-opacity",
        disabled && "opacity-45",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
            checked && !disabled
              ? "border-primary/20 bg-primary/10 text-primary"
              : "border-white/[0.06] bg-white/[0.03] text-white/45",
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-[12.5px] font-medium text-white/85">{label}</div>
          {description && <div className="mt-0.5 truncate text-[10.5px] text-white/35">{description}</div>}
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
  const fpsOptions = show120 ? BASE_FPS_OPTIONS : BASE_FPS_OPTIONS.filter((o) => o.value !== 120);
  const rawMaxLabel =
    caps?.rawWidth && caps?.rawHeight ? `${caps.rawWidth}×${caps.rawHeight}` : "Native max";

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
    <div className="panel relative flex h-full min-h-0 flex-col rounded-[22px] p-3.5">
      <div className="flex items-center justify-between px-1 pt-0.5 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.035]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
          </div>
          <div>
            <div className="text-[13px] leading-tight font-semibold tracking-[-0.01em] text-white">
              Camera controls
            </div>
            <div className="text-[10px] text-white/35">Changes apply live</div>
          </div>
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
          <TooltipContent>Reset all controls</TooltipContent>
        </Tooltip>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="grid w-full grid-cols-3">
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

        <ScrollArea className="-mr-1.5 mt-4 min-h-0 flex-1 pr-1.5">
          <div className="pb-1">
            {/* ---------------- CAMERA ---------------- */}
            <TabsContent value="camera" className="mt-0 space-y-4">
              <div>
                <SectionLabel>Source</SectionLabel>
                {device.connected ? (
                  <div className="panel-soft flex items-center gap-2.5 rounded-xl p-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
                      {device.transport === "usb" ? (
                        <Usb className="h-4 w-4 text-primary" />
                      ) : (
                        <Wifi className="h-4 w-4 text-primary" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium text-white">{device.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-white/40">
                        {transportLabel(device.transport)}
                        {device.battery !== null && (
                          <>
                            <span className="text-white/20">·</span>
                            Battery {device.battery}%
                          </>
                        )}
                      </div>
                    </div>
                    <span className="relative flex h-2 w-2">
                      <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />
                      <span className="relative h-2 w-2 rounded-full bg-primary" />
                    </span>
                  </div>
                ) : demoFeed ? (
                  <div className="panel-soft flex items-center gap-2.5 rounded-xl p-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#b8f35a]/20 bg-[#b8f35a]/10">
                      <Smartphone className="h-4 w-4 text-[#b8f35a]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium text-white">Demo signal</div>
                      <div className="mt-0.5 text-[10.5px] text-white/40">Simulated feed for exploring controls</div>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-[#b8f35a]" />
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-white/[0.09] bg-white/[0.015] px-3 py-2.5">
                    <div className="text-[11.5px] text-white/45">No phone connected</div>
                    <button
                      onClick={() => window.dispatchEvent(new CustomEvent("camdesk:open-connect"))}
                      className="text-[11.5px] font-medium text-primary transition-colors hover:text-[#a5ffb7]"
                    >
                      Pair now
                    </button>
                  </div>
                )}
              </div>

              <div>
                <SectionLabel
                  right={<span className="text-[10px] text-white/30">Switch lenses live</span>}
                >
                  Lens
                </SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "front", title: "Front", sub: "Selfie view", icon: ScanFace },
                      { id: "back", title: "Back", sub: "Rear camera", icon: Camera },
                    ] as { id: Facing; title: string; sub: string; icon: typeof Camera }[]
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
                          "group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200",
                          active
                            ? "border-primary/35 bg-primary/[0.085] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_24px_-14px_rgba(110,242,138,0.7)]"
                            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-primary" : "text-white/35 group-hover:text-white/60",
                          )}
                          strokeWidth={1.8}
                        />
                        <div className="min-w-0">
                          <div
                            className={cn(
                              "text-[12.5px] leading-tight font-semibold",
                              active ? "text-white" : "text-white/70",
                            )}
                          >
                            {lens.title}
                          </div>
                          <div className="mt-0.5 text-[10px] text-white/35">{lens.sub}</div>
                        </div>
                        {active && <Check className="ml-auto h-3.5 w-3.5 text-primary" strokeWidth={2.4} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <SectionLabel
                  right={
                    <span className="text-[10px] text-white/30">
                      {settings.aspectMode === "16:9" ? "Widescreen crop" : "Full uncropped"}
                    </span>
                  }
                >
                  Video shape
                </SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: "raw", title: "Raw (Full)", sub: "No cropping", icon: Maximize2 },
                      { id: "16:9", title: "16:9 Wide", sub: "Webcam crop", icon: RectangleHorizontal },
                    ] as { id: AspectMode; title: string; sub: string; icon: typeof Camera }[]
                  ).map((mode) => {
                    const active = settings.aspectMode === mode.id;
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => void updateSettings({ aspectMode: mode.id })}
                        className={cn(
                          "group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200",
                          active
                            ? "border-primary/35 bg-primary/[0.085] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_24px_-14px_rgba(110,242,138,0.7)]"
                            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-primary" : "text-white/35 group-hover:text-white/60",
                          )}
                          strokeWidth={1.8}
                        />
                        <div className="min-w-0">
                          <div
                            className={cn(
                              "text-[12.5px] leading-tight font-semibold",
                              active ? "text-white" : "text-white/70",
                            )}
                          >
                            {mode.title}
                          </div>
                          <div className="mt-0.5 text-[10px] text-white/35">{mode.sub}</div>
                        </div>
                        {active && <Check className="ml-auto h-3.5 w-3.5 text-primary" strokeWidth={2.4} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <SectionLabel
                  right={
                    <span className="font-mono text-[10px] text-white/35">
                      {device.connected && stats.width > 0 ? `Now: ${stats.width}×${stats.height}` : "Quality"}
                    </span>
                  }
                >
                  Resolution
                </SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {RESOLUTION_ORDER.map((key) => {
                    const res = RESOLUTIONS[key];
                    const active = settings.resolution === key;
                    const supported = supportedResSet ? supportedResSet.has(key) : true;
                    const detailNote = key === "max" ? rawMaxLabel : res.note;
                    return (
                      <button
                        key={key}
                        onClick={() => void updateSettings({ resolution: key })}
                        className={cn(
                          "relative rounded-xl border px-3 py-2.5 text-left transition-all duration-200",
                          key === "max" && "col-span-2",
                          active
                            ? "border-primary/40 bg-primary/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_0_24px_-14px_rgba(110,242,138,0.7)]"
                            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]",
                          !supported && !active && "opacity-55",
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={cn(
                              "font-mono text-[14px] font-semibold tracking-tight",
                              active ? "text-white" : "text-white/75",
                            )}
                          >
                            {key === "max" ? "Sensor Max" : res.short}
                          </span>
                          {active ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                          ) : (
                            <span
                              className={cn(
                                "text-[8.5px] font-semibold tracking-[0.1em] uppercase",
                                supported ? "text-primary/65" : "text-white/25",
                              )}
                            >
                              {supported ? (res.badge ?? "Ready") : "Closest"}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-white/40">
                          <span>{key === "max" ? "Full camera sensor" : res.label}</span>
                          <span className="text-white/15">·</span>
                          <span className="font-mono text-[9.5px] text-white/35">{detailNote}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <SectionLabel
                  right={
                    <span className="font-mono text-[10px] text-white/35">
                      {device.connected && stats.fps > 0 ? `Now: ${Math.round(stats.fps)} fps` : "Smoothness"}
                    </span>
                  }
                >
                  Frame rate
                </SectionLabel>
                <div className={cn("grid gap-2", show120 ? "grid-cols-4" : "grid-cols-3")}>
                  {fpsOptions.map((option) => {
                    const active = settings.fps === option.value;
                    const supported = supportedFpsSet ? supportedFpsSet.has(option.value) : true;
                    return (
                      <button
                        key={option.value}
                        onClick={() => void updateSettings({ fps: option.value })}
                        className={cn(
                          "rounded-xl border px-2 py-2 text-center transition-all duration-200",
                          active
                            ? "border-primary/40 bg-primary/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.12] hover:bg-white/[0.04]",
                          !supported && !active && "opacity-50",
                        )}
                      >
                        <div className="flex items-baseline justify-center gap-0.5">
                          <span
                            className={cn(
                              "font-mono text-[15px] leading-none font-semibold",
                              active ? "text-primary" : "text-white/75",
                            )}
                          >
                            {option.value}
                          </span>
                          <span className="text-[9px] text-white/35">fps</span>
                        </div>
                        <div className="mt-1 text-[10px] text-white/40">{option.label}</div>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-snug text-white/38">
                  <Info className="mt-px h-3 w-3 shrink-0" />
                  {caps
                    ? `Your phone reports up to ${rawMaxLabel} · ${caps.maxFps} fps on this lens.`
                    : "Pick 1080p–4K and 60 fps for sharp, smooth video. Use USB or 5 GHz Wi-Fi for best speed."}
                </p>
              </div>

              <div>
                <SectionLabel>Quick switches</SectionLabel>
                <div className="panel-soft divide-y divide-white/[0.05] overflow-hidden rounded-xl">
                  <ToggleRow
                    icon={FlipHorizontal2}
                    label="Mirror video"
                    description="Flip the feed like a mirror"
                    checked={settings.mirror}
                    onCheckedChange={(value) => void updateSettings({ mirror: value })}
                  />
                  <ToggleRow
                    icon={Zap}
                    label="Torch / fill light"
                    description={
                      torchDisabled
                        ? settings.facing === "front"
                          ? "Available on the back camera"
                          : "Not supported by this phone"
                        : "Keep the LED on while streaming"
                    }
                    checked={settings.torch && !torchDisabled}
                    disabled={torchDisabled}
                    onCheckedChange={(value) => void updateSettings({ torch: value })}
                  />
                  <ToggleRow
                    icon={Grid3X3}
                    label="Composition grid"
                    description="Rule-of-thirds overlay"
                    checked={settings.grid}
                    onCheckedChange={(value) => void updateSettings({ grid: value })}
                  />
                </div>
              </div>
            </TabsContent>

            {/* ---------------- LOOK ---------------- */}
            <TabsContent value="look" className="mt-0 space-y-5">
              <div>
                <SectionLabel
                  right={
                    lookChanged ? (
                      <button
                        onClick={() =>
                          void updateSettings({ filter: "none", brightness: 1, contrast: 1, saturation: 1, zoom: 1 })
                        }
                        className="text-[10.5px] font-medium text-primary transition-colors hover:text-[#a5ffb7]"
                      >
                        Reset look
                      </button>
                    ) : undefined
                  }
                >
                  Color grade
                </SectionLabel>
                <div className="grid grid-cols-3 gap-2">
                  {FILTER_ORDER.map((key) => {
                    const active = settings.filter === key;
                    return (
                      <button
                        key={key}
                        onClick={() => void updateSettings({ filter: key })}
                        className={cn(
                          "group relative rounded-xl border p-1.5 text-left transition-all duration-200",
                          active
                            ? "border-primary/45 bg-primary/[0.07] shadow-[0_0_22px_-12px_rgba(110,242,138,0.65)]"
                            : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14] hover:bg-white/[0.04]",
                        )}
                      >
                        <div
                          className="relative h-[34px] w-full overflow-hidden rounded-lg ring-1 ring-white/[0.08] ring-inset"
                          style={{ background: FILTER_SWATCHES[key] }}
                        >
                          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.28),transparent_55%)]" />
                          {active && (
                            <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[#04130a] shadow">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          )}
                        </div>
                        <div
                          className={cn(
                            "mt-1.5 px-0.5 pb-0.5 text-[10.5px] font-medium",
                            active ? "text-white" : "text-white/55 group-hover:text-white/80",
                          )}
                        >
                          {FILTER_LABELS[key]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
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

              <div className="h-px bg-white/[0.055]" />

              <div>
                <SectionLabel right={<span className="font-mono text-[10.5px] text-primary">{settings.zoom.toFixed(2)}×</span>}>
                  Framing
                </SectionLabel>
                <SliderRow
                  label="Zoom & crop"
                  value={settings.zoom}
                  min={1}
                  max={3}
                  step={0.05}
                  onCommit={(value) => void updateSettings({ zoom: value })}
                  format={(value) => `${value.toFixed(2)}×`}
                  hint="Crops in on the sensor for a tighter shot — works on every camera."
                />
                <div className="mt-2 flex gap-1.5">
                  {[1, 1.25, 1.5, 2].map((zoom) => (
                    <button
                      key={zoom}
                      onClick={() => void updateSettings({ zoom })}
                      className={cn(
                        "h-7 flex-1 rounded-lg border font-mono text-[10.5px] font-medium transition-colors",
                        Math.abs(settings.zoom - zoom) < 0.025
                          ? "border-primary/35 bg-primary/10 text-primary"
                          : "border-white/[0.055] bg-white/[0.02] text-white/45 hover:border-white/[0.12] hover:text-white/75",
                      )}
                    >
                      {zoom}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-px bg-white/[0.055]" />

              <div>
                <SectionLabel right={<span className="text-[10px] text-white/30">Bandwidth</span>}>
                  Stream detail
                </SectionLabel>
                <SliderRow
                  label="Frame quality"
                  value={Math.round(settings.jpegQuality * 100)}
                  min={55}
                  max={96}
                  step={1}
                  onCommit={(value) => void updateSettings({ jpegQuality: value / 100 })}
                  format={(value) => `${Math.round(value)}%`}
                  hint="Higher values keep fine textures crisp but use more Wi-Fi bandwidth."
                />
              </div>
            </TabsContent>

            {/* ---------------- OUTPUT ---------------- */}
            <TabsContent value="output" className="mt-0 space-y-4">
              <div
                className={cn(
                  "relative overflow-hidden rounded-2xl border p-3.5",
                  vcamActive
                    ? "border-primary/25 bg-gradient-to-br from-primary/[0.11] via-primary/[0.03] to-transparent"
                    : "border-white/[0.065] bg-white/[0.025]",
                )}
              >
                <div className="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full bg-primary/10 blur-2xl" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-xl border",
                        vcamActive
                          ? "border-primary/25 bg-primary/15 text-primary"
                          : "border-white/[0.08] bg-white/[0.04] text-white/55",
                      )}
                    >
                      <MonitorUp className="h-[18px] w-[18px]" />
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-white">CamDesk Virtual Camera</div>
                      <div className="mt-0.5 text-[10.5px] text-white/40">DirectShow · 64-bit apps</div>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-[0.1em] uppercase",
                      vcamActive
                        ? "border-primary/25 bg-primary/10 text-primary"
                        : vcamInstalled
                          ? "border-white/[0.08] bg-white/[0.04] text-white/50"
                          : "border-amber-300/20 bg-amber-300/[0.08] text-amber-200/80",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1 w-1 rounded-full",
                        vcamActive ? "bg-primary" : vcamInstalled ? "bg-white/40" : "bg-amber-300",
                      )}
                    />
                    {vcamActive ? "On air" : vcamInstalled ? "Ready" : "Setup"}
                  </span>
                </div>

                <p className="relative mt-3 text-[11.5px] leading-relaxed text-white/48">
                  {vcamActive
                    ? "Your phone feed is being broadcast to the system. Choose “CamDesk Virtual Camera” inside any supported app."
                    : "Send your phone camera to Zoom, Meet, Teams, OBS, Discord and more — no cloud relay involved."}
                </p>

                <Button
                  disabled={vcamBusy}
                  onClick={() => void setVirtualCameraEnabled(!vcamActive)}
                  variant={vcamActive ? "secondary" : "default"}
                  className={cn(
                    "relative mt-3.5 h-10 w-full",
                    vcamActive && "border-red-400/20 bg-red-500/[0.08] text-red-200 hover:bg-red-500/[0.14] hover:text-red-100",
                  )}
                >
                  {vcamBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MonitorUp className="h-4 w-4" />
                  )}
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
                    className="mt-2.5 w-full text-center text-[10.5px] text-white/30 transition-colors hover:text-red-300 disabled:opacity-40"
                  >
                    Uninstall virtual camera driver
                  </button>
                )}
              </div>

              <div>
                <SectionLabel>Pick it in</SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {STREAM_APPS.map((appItem) => (
                    <div
                      key={appItem.name}
                      className="panel-soft flex items-center gap-2 rounded-xl px-2.5 py-2"
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[9px] font-bold"
                        style={{
                          color: appItem.color,
                          backgroundColor: `${appItem.color}1c`,
                          boxShadow: `inset 0 0 0 1px ${appItem.color}26`,
                        }}
                      >
                        {appItem.tag}
                      </span>
                      <span className="truncate text-[11px] font-medium text-white/65">{appItem.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <SectionLabel>Local stream</SectionLabel>
                <div className="panel-soft flex items-center gap-2 rounded-xl py-2 pr-1.5 pl-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[9px] font-semibold tracking-[0.12em] text-white/30 uppercase">
                      MJPEG · token protected
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-white/60">
                      {session
                        ? `${session.streamUrl.replace("http://", "")}?t=${session.token}`
                        : "starting local server…"}
                    </div>
                  </div>
                  <Button size="icon-sm" variant="ghost" onClick={() => void copyStreamUrl()} aria-label="Copy stream URL">
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="panel-soft rounded-xl p-3">
                <SectionLabel>Output checklist</SectionLabel>
                <div className="space-y-2">
                  {[
                    { label: "Phone connected", done: device.connected },
                    { label: "Virtual camera installed", done: vcamInstalled },
                    { label: "Virtual camera on air", done: vcamActive },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2 text-[11.5px]">
                      <span
                        className={cn(
                          "flex h-4 w-4 items-center justify-center rounded-full border",
                          item.done
                            ? "border-primary/35 bg-primary/15 text-primary"
                            : "border-white/[0.1] bg-white/[0.02] text-transparent",
                        )}
                      >
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                      <span className={item.done ? "text-white/80" : "text-white/40"}>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="flex items-start gap-1.5 text-[10.5px] leading-snug text-white/30">
                <Info className="mt-px h-3 w-3 shrink-0" />
                {session?.virtualCamera.note ??
                  "One-time setup. Windows may show a UAC prompt to register the virtual camera."}
              </p>
            </TabsContent>
          </div>
        </ScrollArea>
      </Tabs>
      <div className="pointer-events-none absolute inset-x-px bottom-px h-6 rounded-b-[22px] bg-gradient-to-t from-[#080c09] via-[#080c09]/80 to-transparent" />
    </div>
  );
}
