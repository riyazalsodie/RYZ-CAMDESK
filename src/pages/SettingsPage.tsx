import {
  Check,
  Copy,
  ExternalLink,
  Keyboard,
  Loader2,
  Lock,
  MonitorUp,
  Palette,
  RotateCcw,
  Router,
  ShieldCheck,
  Sparkles,
  Wifi,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CamDeskMark } from "@/components/Logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { api, isTauri } from "@/lib/api";
import { cn, copyText } from "@/lib/utils";

interface SettingsPageProps {
  store: CamDeskStore;
  reduceMotion: boolean;
  onToggleReduceMotion: (value: boolean) => void;
}

const SHORTCUTS = [
  { keys: ["Space"], label: "Freeze / resume the live feed" },
  { keys: ["M"], label: "Mirror the video" },
  { keys: ["G"], label: "Toggle rule-of-thirds grid" },
  { keys: ["S"], label: "Capture a full-resolution snapshot" },
  { keys: ["F"], label: "Enter or exit fullscreen preview" },
];

export function SettingsPage({ store, reduceMotion, onToggleReduceMotion }: SettingsPageProps) {
  const {
    session,
    vcamBusy,
    resetSettings,
    installVirtualCamera,
    uninstallVirtualCamera,
    setVirtualCameraEnabled,
  } = store;
  const [copied, setCopied] = useState<string | null>(null);

  const vcam = session?.virtualCamera;
  const installed = Boolean(vcam?.installed);
  const active = Boolean(vcam?.active);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    const ok = await copyText(value);
    if (ok) {
      setCopied(key);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1600);
    } else {
      toast.error("Couldn't copy to clipboard");
    }
  };

  const openLocal = async () => {
    try {
      await api.openPhoneClient("usb");
    } catch (err) {
      toast.error("Couldn't open the browser", { description: err instanceof Error ? err.message : String(err) });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col px-5 pt-4 pb-6 xl:px-6">
      <div>
        <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] text-white">Settings</h1>
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          Driver, pairing server, appearance and privacy — everything lives on this PC.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* LEFT */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Virtual camera */}
          <section className="panel relative overflow-hidden rounded-[22px] p-5">
            <div
              className={cn(
                "pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full blur-[80px]",
                active ? "bg-primary/[0.16]" : "bg-white/[0.035]",
              )}
            />
            <div className="relative flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-2xl border",
                    active
                      ? "border-primary/25 bg-primary/[0.12] text-primary"
                      : "border-white/[0.08] bg-white/[0.035] text-white/50",
                  )}
                >
                  <MonitorUp className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-white">
                      Virtual camera
                    </h2>
                    <Badge
                      variant={active ? "default" : installed ? "secondary" : "warn"}
                      className="h-[19px] px-2 text-[8.5px]"
                    >
                      {active ? "On air" : installed ? "Installed" : "Not installed"}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-white/40">
                    CamDesk Virtual Camera · DirectShow output
                  </div>
                </div>
              </div>
              <Switch
                checked={active}
                disabled={vcamBusy}
                onCheckedChange={(checked) => void setVirtualCameraEnabled(checked)}
                aria-label="Toggle virtual camera"
              />
            </div>

            <p className="relative mt-4 text-[12px] leading-relaxed text-white/48">
              Makes your phone camera appear as a real webcam inside desktop apps. CamDesk embeds a lightweight
              64-bit DirectShow filter and pumps decoded frames through shared memory — no external driver
              package or cloud service.
            </p>

            <div className="relative mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Driver", value: installed ? "Registered" : "Not present" },
                { label: "Pipeline", value: "Shared memory" },
                { label: "Apps", value: "64-bit desktop" },
              ].map((item) => (
                <div key={item.label} className="panel-soft rounded-xl px-3 py-2.5">
                  <div className="text-[9px] font-semibold tracking-[0.13em] text-white/30 uppercase">
                    {item.label}
                  </div>
                  <div className="mt-1 truncate text-[11.5px] font-medium text-white/75">{item.value}</div>
                </div>
              ))}
            </div>

            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              {!installed ? (
                <Button
                  size="sm"
                  className="h-9 px-4"
                  disabled={vcamBusy}
                  onClick={() => void installVirtualCamera()}
                >
                  {vcamBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MonitorUp className="h-4 w-4" />}
                  Install virtual camera
                </Button>
              ) : active ? (
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-9 px-4"
                  disabled={vcamBusy}
                  onClick={() => void setVirtualCameraEnabled(false)}
                >
                  {vcamBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MonitorUp className="h-4 w-4" />}
                  Stop virtual camera
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="h-9 px-4"
                  disabled={vcamBusy}
                  onClick={() => void setVirtualCameraEnabled(true)}
                >
                  {vcamBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MonitorUp className="h-4 w-4" />}
                  Start virtual camera
                </Button>
              )}
              {installed && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-9 px-3 text-white/45 hover:text-red-300"
                  disabled={vcamBusy}
                  onClick={() => void uninstallVirtualCamera()}
                >
                  Uninstall
                </Button>
              )}
              <span className="ml-auto font-mono text-[9.5px] text-white/25">
                {isTauri ? "win-x64 · DirectShow" : "preview mode"}
              </span>
            </div>

            <div className="relative mt-3.5 flex items-start gap-2 rounded-xl border border-amber-300/[0.12] bg-amber-300/[0.035] px-3 py-2.5 text-[10.5px] leading-relaxed text-amber-100/55">
              <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-amber-200/65" />
              <span>
                One-time installation registers the filter for all users and asks for administrator approval via a
                Windows UAC prompt. 32-bit legacy apps are not supported.
              </span>
            </div>
          </section>

          {/* Pairing server */}
          <section className="panel rounded-[22px] p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Router className="h-3.5 w-3.5 text-primary" />
                  <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-white">
                    Pairing &amp; local server
                  </h2>
                </div>
                <div className="mt-0.5 text-[11.5px] text-white/40">
                  Embedded Rust relay · runs only while CamDesk is open
                </div>
              </div>
              <Badge variant="default" className="h-[19px] gap-1.5 px-2 text-[8.5px]">
                <span className="h-1 w-1 rounded-full bg-primary" />
                Running
              </Badge>
            </div>

            <div className="mt-4 divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02]">
              {[
                {
                  key: "lan",
                  label: "Pairing URL (Wi-Fi)",
                  value: session?.connectUrl ?? "—",
                  copy: session?.connectUrl ?? "",
                },
                {
                  key: "usb",
                  label: "USB loopback URL",
                  value: session?.usbUrl ?? "—",
                  copy: session?.usbUrl ?? "",
                },
                {
                  key: "code",
                  label: "Pairing code",
                  value: session?.pairingCode ?? "······",
                  copy: session?.pairingCode ?? "",
                  accent: true,
                },
              ].map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-24 shrink-0 text-[11px] text-white/38">{row.label}</div>
                  <div className="min-w-0 flex-1 truncate text-right font-mono text-[10.5px] text-white/65">
                    {row.value}
                  </div>
                  <button
                    onClick={() => void handleCopy(row.key, row.copy)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/30 transition-colors hover:bg-white/[0.06] hover:text-white"
                    aria-label={`Copy ${row.label}`}
                  >
                    {copied === row.key ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" className="h-9 px-4" onClick={() => void openLocal()}>
                <ExternalLink className="h-3.5 w-3.5" />
                Open camera app on this PC
              </Button>
              <Button size="sm" variant="ghost" className="h-9 px-3 text-white/45" onClick={() => void handleCopy("pair", session?.connectUrl ?? "")}>
                <Copy className="h-3.5 w-3.5" />
                Copy pairing link
              </Button>
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-white/30">
              The pairing code changes every time CamDesk starts. Only devices on your local network (or tunneled
              over ADB) that know the current code can send frames.
            </p>
          </section>
        </div>

        {/* RIGHT */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Appearance */}
          <section className="panel rounded-[22px] p-5">
            <div className="flex items-center gap-2">
              <Palette className="h-3.5 w-3.5 text-primary" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-white">Appearance</h2>
            </div>
            <div className="mt-4 grid grid-cols-[168px_minmax(0,1fr)] items-center gap-4">
              {/* mini app preview */}
              <div className="relative h-[112px] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#020403] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                <div className="flex h-full gap-1.5">
                  <div className="flex w-[30px] flex-col gap-1 rounded-lg border border-white/[0.05] bg-white/[0.025] p-1">
                    <CamDeskMark size={14} />
                    <div className="mt-1 h-[10px] rounded-[3px] bg-primary/25" />
                    <div className="h-[10px] rounded-[3px] bg-white/[0.05]" />
                    <div className="h-[10px] rounded-[3px] bg-white/[0.05]" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="h-[9px] w-[48%] rounded-[3px] bg-white/[0.14]" />
                    <div className="relative flex-1 overflow-hidden rounded-lg border border-primary/15 bg-[radial-gradient(circle_at_25%_20%,rgba(110,242,138,0.28),transparent_55%),linear-gradient(160deg,#08130c,#030605)]">
                      <div className="absolute top-1.5 right-1.5 h-[7px] w-[22px] rounded-full bg-primary/80" />
                      <div className="absolute bottom-1.5 left-1.5 h-[6px] w-[34px] rounded-full bg-white/15" />
                    </div>
                    <div className="flex gap-1">
                      <div className="h-[14px] flex-1 rounded-[4px] border border-primary/25 bg-primary/10" />
                      <div className="h-[14px] flex-1 rounded-[4px] bg-white/[0.04]" />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[13.5px] font-semibold text-white">OLED Black</span>
                  <span className="flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[9px] font-semibold tracking-[0.08em] text-primary uppercase">
                    <Check className="h-2.5 w-2.5" />
                    Active
                  </span>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/43">
                  True-black surfaces with an Aurora Green accent, tuned for dark studios and low-light desks.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  {["#030504", "#0b110d", "#6ef28a", "#b8f35a", "#f1f7f2"].map((color) => (
                    <span
                      key={color}
                      className="h-5 w-5 rounded-full border border-white/15 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.25)]"
                      style={{ backgroundColor: color }}
                      title={color}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl border border-white/[0.055] bg-white/[0.02] px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-white/35" />
                <div>
                  <div className="text-[12.5px] font-medium text-white/82">Reduce motion</div>
                  <div className="mt-0.5 text-[10.5px] text-white/35">Pause ambient animations and transitions</div>
                </div>
              </div>
              <Switch checked={reduceMotion} onCheckedChange={onToggleReduceMotion} />
            </div>
          </section>

          {/* Shortcuts */}
          <section className="panel rounded-[22px] p-5">
            <div className="flex items-center gap-2">
              <Keyboard className="h-3.5 w-3.5 text-primary" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-white">Keyboard shortcuts</h2>
              <span className="ml-auto text-[10px] text-white/28">Works in Studio</span>
            </div>
            <div className="mt-3.5 divide-y divide-white/[0.045]">
              {SHORTCUTS.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="text-[12px] text-white/55">{item.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.keys.map((key) => (
                      <kbd
                        key={key}
                        className="flex h-6 min-w-6 items-center justify-center rounded-md border border-white/[0.09] bg-white/[0.045] px-2 font-mono text-[10px] font-medium text-white/70 shadow-[inset_0_-1px_0_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.07)]"
                      >
                        {key}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Privacy & data */}
          <section className="panel rounded-[22px] p-5">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-primary" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-white">Privacy &amp; data</h2>
            </div>
            <div className="mt-3.5 grid grid-cols-3 gap-2">
              {[
                { icon: Wifi, label: "Transport", value: "LAN / USB" },
                { icon: ShieldCheck, label: "Cloud relay", value: "Never" },
                { icon: Lock, label: "Written to disk", value: "Never" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.label} className="panel-soft rounded-xl px-3 py-2.5">
                    <Icon className="h-3.5 w-3.5 text-primary/70" />
                    <div className="mt-2 text-[9px] font-semibold tracking-[0.12em] text-white/30 uppercase">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11.5px] font-medium text-white/75">{item.value}</div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.055] bg-white/[0.02] px-3.5 py-3">
              <div>
                <div className="text-[12.5px] font-medium text-white/80">Reset all camera controls</div>
                <div className="mt-0.5 text-[10.5px] text-white/35">
                  Restores lens, resolution, fps, look and toggles to defaults
                </div>
              </div>
              <Button size="sm" variant="secondary" className="h-8 px-3 text-[11.5px]" onClick={() => void resetSettings()}>
                <RotateCcw className="h-3 w-3" />
                Reset
              </Button>
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-white/[0.05] pt-3.5 text-[10.5px] text-white/28">
              <span className="flex items-center gap-2">
                <CamDeskMark size={15} />
                CamDesk v1.0.0 · Rust + Tauri v2
              </span>
              <span className="font-mono">{session?.os ?? "win32"} · local-first</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
