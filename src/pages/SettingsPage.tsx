import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Keyboard,
  Loader2,
  Lock,
  MonitorUp,
  RotateCcw,
  Router,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { CamDeskMark } from "@/components/Logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { api, isTauri } from "@/lib/api";
import { APP_VERSION } from "@/lib/types";
import { cn, copyText } from "@/lib/utils";

interface SettingsPageProps {
  store: CamDeskStore;
  reduceMotion: boolean;
  onToggleReduceMotion: (value: boolean) => void;
}

const SHORTCUTS = [
  { key: "Space", label: "Pause or resume feed" },
  { key: "M", label: "Mirror video" },
  { key: "G", label: "Toggle guide grid" },
  { key: "S", label: "Save snapshot" },
  { key: "F", label: "Fullscreen preview" },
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
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-5 pt-4 pb-6">
      <div>
        <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.025em] text-white">Settings</h1>
        <p className="mt-0.5 text-[12.5px] text-white/45">
          Virtual camera driver, local server, shortcuts, and preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* LEFT COLUMN */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Virtual Camera */}
          <section className="panel rounded-2xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-xl",
                    active ? "bg-primary/14 text-primary" : "bg-white/[0.05] text-white/50",
                  )}
                >
                  <MonitorUp className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14.5px] font-semibold text-white">Virtual camera</h2>
                    <Badge
                      variant={active ? "default" : installed ? "secondary" : "warn"}
                      className="h-5 px-2 text-[9px]"
                    >
                      {active ? "On air" : installed ? "Installed" : "Not installed"}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-white/40">64-bit DirectShow output</div>
                </div>
              </div>
              <Switch
                checked={active}
                disabled={vcamBusy}
                onCheckedChange={(checked) => void setVirtualCameraEnabled(checked)}
                aria-label="Toggle virtual camera"
              />
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-white/48">
              Exposes your phone feed as “CamDesk Virtual Camera” in Zoom, Google Meet, OBS, Teams, and Discord.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {!installed ? (
                <Button size="sm" className="h-8 px-3.5 text-[12px]" disabled={vcamBusy} onClick={() => void installVirtualCamera()}>
                  {vcamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MonitorUp className="h-3.5 w-3.5" />}
                  Install driver
                </Button>
              ) : active ? (
                <Button size="sm" variant="destructive" className="h-8 px-3.5 text-[12px]" disabled={vcamBusy} onClick={() => void setVirtualCameraEnabled(false)}>
                  {vcamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MonitorUp className="h-3.5 w-3.5" />}
                  Stop
                </Button>
              ) : (
                <Button size="sm" className="h-8 px-3.5 text-[12px]" disabled={vcamBusy} onClick={() => void setVirtualCameraEnabled(true)}>
                  {vcamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MonitorUp className="h-3.5 w-3.5" />}
                  Start
                </Button>
              )}
              {installed && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-3 text-[12px] text-white/45 hover:text-red-300"
                  disabled={vcamBusy}
                  onClick={() => void uninstallVirtualCamera()}
                >
                  Uninstall
                </Button>
              )}
              <span className="ml-auto font-mono text-[10px] text-white/28">
                {isTauri ? "win-x64" : "preview"}
              </span>
            </div>

            <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-amber-300/[0.12] bg-amber-300/[0.04] px-3 py-2 text-[11px] leading-relaxed text-amber-100/60">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-200/70" />
              <span>Installing or uninstalling asks for a one-time Windows admin (UAC) confirmation.</span>
            </div>
          </section>

          {/* Local Server */}
          <section className="panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-white">
                <Router className="h-4 w-4 text-primary" />
                Local server
              </div>
              <Badge variant="default" className="h-5 gap-1.5 px-2 text-[9px]">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                Running
              </Badge>
            </div>

            <div className="panel-soft mt-3.5 divide-y divide-white/[0.05] overflow-hidden rounded-xl">
              {[
                { key: "lan", label: "Wi-Fi URL", value: session?.connectUrl ?? "—" },
                { key: "port", label: "HTTP port", value: session ? String(session.httpPort) : "—" },
                { key: "usb", label: "USB URL", value: session?.usbUrl ?? "—" },
                { key: "code", label: "Pairing code", value: session?.pairingCode ?? "······", accent: true },
              ].map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="shrink-0 text-[11.5px] text-white/42">{row.label}</span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-right font-mono text-[11px]",
                      row.accent ? "font-semibold tracking-[0.14em] text-primary" : "text-white/70",
                    )}
                  >
                    {row.value}
                  </span>
                  <button
                    onClick={() => void handleCopy(row.key, row.value === "—" ? "" : row.value)}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/32 transition-colors hover:bg-white/[0.06] hover:text-white"
                    aria-label={`Copy ${row.label}`}
                  >
                    {copied === row.key ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              ))}
            </div>

            <Button variant="secondary" size="sm" className="mt-3 h-8 px-3.5 text-[12px]" onClick={() => void openLocal()}>
              <ExternalLink className="h-3.5 w-3.5" />
              Open camera on this PC
            </Button>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Preferences */}
          <section className="panel rounded-2xl p-5">
            <div className="flex items-center gap-2 text-[14.5px] font-semibold text-white">
              <SlidersHorizontal className="h-4 w-4 text-primary" />
              Preferences
            </div>

            <div className="panel-soft mt-3.5 divide-y divide-white/[0.05] overflow-hidden rounded-xl">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div>
                  <div className="text-[12.5px] font-medium text-white/85">Theme</div>
                  <div className="text-[11px] text-white/38">OLED Black with Aurora Green accents</div>
                </div>
                <span className="rounded-md bg-primary/12 px-2 py-0.5 text-[10.5px] font-medium text-primary">
                  Active
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div>
                  <div className="text-[12.5px] font-medium text-white/85">Reduce motion</div>
                  <div className="text-[11px] text-white/38">Pause subtle interface animations</div>
                </div>
                <Switch checked={reduceMotion} onCheckedChange={onToggleReduceMotion} />
              </div>

              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div>
                  <div className="text-[12.5px] font-medium text-white/85">Reset camera defaults</div>
                  <div className="text-[11px] text-white/38">Restore lens, resolution, framing, and look</div>
                </div>
                <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11.5px]" onClick={() => void resetSettings()}>
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </Button>
              </div>
            </div>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="panel rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-white">
                <Keyboard className="h-4 w-4 text-primary" />
                Keyboard shortcuts
              </div>
              <span className="text-[10.5px] text-white/32">Studio</span>
            </div>

            <div className="mt-3 divide-y divide-white/[0.045]">
              {SHORTCUTS.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <span className="text-[12px] text-white/58">{item.label}</span>
                  <kbd className="flex h-6 min-w-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.05] px-2 font-mono text-[10.5px] font-medium text-white/75">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          {/* Privacy & About */}
          <section className="panel rounded-2xl px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="h-3.5 w-3.5 text-primary" />
                <span className="text-[12px] text-white/62">100% local · No account · No cloud relay</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-white/35">
                <CamDeskMark size={14} />
                <span>v{APP_VERSION}</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
