import { useState } from "react";
import {
  ArrowRight,
  BatteryMedium,
  Cable,
  Check,
  Copy,
  ExternalLink,
  History,
  MonitorUp,
  Play,
  QrCode,
  ShieldCheck,
  Smartphone,
  Usb,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import type { ConnectTab } from "@/components/ConnectModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { api } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import {
  cn,
  copyText,
  formatRelativeTime,
  platformLabel,
  transportLabel,
} from "@/lib/utils";

interface DevicesPageProps {
  store: CamDeskStore;
  onOpenConnect: (tab?: ConnectTab) => void;
  onNavigate: (workspace: Workspace) => void;
}

export function DevicesPage({ store, onOpenConnect, onNavigate }: DevicesPageProps) {
  const { session, device, recent, stats, disconnect, connectDemoPhone } = store;
  const [copied, setCopied] = useState<string | null>(null);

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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] text-white">Devices</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Pair a phone, pick a transport and manage your camera links.
          </p>
        </div>
        <Button size="sm" className="h-9 px-4" onClick={() => onOpenConnect("qr")}>
          <QrCode className="h-4 w-4" />
          Pair a phone
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3.5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)]">
        {/* LEFT */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Active device */}
          <section
            className={cn(
              "panel relative overflow-hidden rounded-[22px] p-5",
              device.connected && "border-primary/[0.16]",
            )}
          >
            {device.connected && (
              <>
                <div className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-primary/[0.12] blur-[90px]" />
                <div className="dot-grid-green pointer-events-none absolute top-0 right-0 h-48 w-64 opacity-[0.16] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_72%)]" />
              </>
            )}
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.16em] text-white/35 uppercase">
                  Active device
                </div>
                <div className="mt-1.5 text-[17px] font-semibold tracking-[-0.02em] text-white">
                  {device.connected ? device.name : "No phone connected"}
                </div>
              </div>
              {device.connected ? (
                <Badge variant="default" className="h-6 gap-1.5 px-2.5 text-[9px]">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />
                    <span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
                  </span>
                  Streaming live
                </Badge>
              ) : (
                <Badge variant="secondary" className="h-6 px-2.5 text-[9px]">
                  Standby
                </Badge>
              )}
            </div>

            {device.connected ? (
              <>
                <div className="relative mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[
                    {
                      label: "Connection",
                      value: transportLabel(device.transport),
                      icon: device.transport === "usb" ? Usb : Wifi,
                    },
                    {
                      label: "Battery",
                      value: device.battery !== null ? `${device.battery}%` : "—",
                      icon: BatteryMedium,
                    },
                    {
                      label: "Signal",
                      value: stats.latencyMs > 0 ? `${stats.latencyMs} ms` : "Stable",
                      icon: MonitorUp,
                    },
                    {
                      label: "Frame",
                      value: stats.width > 0 ? `${stats.width}×${stats.height}` : "Waiting…",
                      icon: Play,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="panel-soft rounded-xl px-3 py-2.5">
                        <div className="flex items-center gap-1.5 text-[9.5px] font-semibold tracking-[0.13em] text-white/32 uppercase">
                          <Icon className="h-3 w-3" />
                          {item.label}
                        </div>
                        <div className="mt-1.5 truncate font-mono text-[12.5px] font-medium text-white/85">
                          {item.value}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="relative mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-white/45">
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    {settingsFacing(device.facing)} camera active
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="text-white/20">•</span>
                    {device.lenses.length || 2} lenses detected
                  </span>
                  {device.capabilities && (
                    <span className="flex items-center gap-1.5">
                      <span className="text-white/20">•</span>
                      Up to {device.capabilities.maxWidth}×{device.capabilities.maxHeight} @ {device.capabilities.maxFps} fps
                    </span>
                  )}
                </div>

                <div className="relative mt-5 flex flex-wrap gap-2">
                  <Button size="sm" className="h-9 px-4" onClick={() => onNavigate("studio")}>
                    Open Studio
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="secondary" className="h-9 px-4" onClick={() => void disconnect()}>
                    Disconnect phone
                  </Button>
                </div>
              </>
            ) : (
              <div className="relative mt-4 flex flex-col items-center gap-5 py-3 sm:flex-row sm:py-4">
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                  <div className="absolute inset-0 rounded-full border border-primary/15" />
                  <div className="absolute inset-2.5 rounded-full border border-dashed border-primary/20" />
                  <div className="absolute inset-6 rounded-full bg-primary/[0.08] blur-lg" />
                  <Smartphone className="relative h-10 w-10 text-primary/80" strokeWidth={1.5} />
                  <span className="absolute top-1.5 right-3 flex h-6 w-6 items-center justify-center rounded-full border border-primary/25 bg-[#0a130d]">
                    <QrCode className="h-3 w-3 text-primary" />
                  </span>
                  <span className="absolute bottom-2 left-2 flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.09] bg-[#0a130d]">
                    <Wifi className="h-3 w-3 text-white/50" />
                  </span>
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <div className="text-[15px] font-semibold tracking-[-0.01em] text-white">
                    Your phone is one scan away
                  </div>
                  <p className="mx-auto mt-1.5 max-w-[440px] text-[12px] leading-relaxed text-white/45 sm:mx-0">
                    Use Wi-Fi for instant pairing, or USB for a rock-solid wired link on Android. Your camera stays
                    on your local network the whole time.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
                    <Button size="sm" className="h-9 px-4" onClick={() => onOpenConnect("qr")}>
                      <QrCode className="h-3.5 w-3.5" />
                      Pair a phone
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-9 px-4"
                      onClick={() => {
                        connectDemoPhone();
                        toast("Demo feed started", { description: "Explore the Studio workspace with a simulated signal." });
                        onNavigate("studio");
                      }}
                    >
                      <Play className="h-3 w-3 fill-current text-primary" />
                      Preview demo feed
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Connection methods */}
          <section>
            <div className="mb-2.5 flex items-center justify-between px-1">
              <span className="text-[10px] font-semibold tracking-[0.16em] text-white/38 uppercase">
                Choose how to connect
              </span>
              <span className="text-[10px] text-white/25">Same network or one cable</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <MethodCard
                icon={QrCode}
                title="Wi-Fi · Scan QR"
                badge="Fastest"
                description="Point your phone camera at the code. Works with iPhone and Android — nothing to install."
                meta={["TLS encrypted", "~18 ms"]}
                action="Show QR code"
                onClick={() => onOpenConnect("qr")}
              />
              <MethodCard
                icon={Cable}
                title="USB cable"
                badge="Lowest latency"
                description="Android + ADB. CamDesk tunnels localhost and opens the camera in your phone browser automatically."
                meta={["~6 ms", "No Wi-Fi needed"]}
                action="Connect via USB"
                onClick={() => onOpenConnect("usb")}
              />
              <MethodCard
                icon={ExternalLink}
                title="Manual link"
                description="Open a private URL in any phone browser on your Wi-Fi, or launch the camera app right here on this PC."
                meta={["Any browser", "Copy & open"]}
                action="View link"
                onClick={() => onOpenConnect("manual")}
              />
            </div>
          </section>

          {/* Recent devices */}
          <section className="panel rounded-[22px] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-3.5 w-3.5 text-white/40" />
                <span className="text-[10px] font-semibold tracking-[0.16em] text-white/38 uppercase">
                  Recent devices
                </span>
              </div>
              <span className="text-[10px] text-white/25">Stored on this PC only</span>
            </div>
            {recent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.08] bg-white/[0.012] px-4 py-5 text-center">
                <p className="text-[12px] font-medium text-white/55">No recent devices yet</p>
                <p className="mt-1 text-[11px] text-white/32">
                  Your paired phones will appear here for quick reference next time.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {recent.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0.5 last:pb-0.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03]">
                      {item.transport === "usb" ? (
                        <Usb className="h-3.5 w-3.5 text-primary/80" />
                      ) : (
                        <Wifi className="h-3.5 w-3.5 text-primary/80" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-medium text-white/85">{item.name}</div>
                      <div className="mt-0.5 text-[10.5px] text-white/35">
                        {platformLabel(item.platform)} · {transportLabel(item.transport)}
                      </div>
                    </div>
                    <span className="shrink-0 text-[10.5px] text-white/30">{formatRelativeTime(item.lastSeen)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT */}
        <div className="flex min-w-0 flex-col gap-3.5">
          {/* Server */}
          <section className="panel rounded-[22px] p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.16em] text-white/38 uppercase">
                  Connection server
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-white">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />
                    <span className="relative h-2 w-2 rounded-full bg-primary" />
                  </span>
                  Local server ready
                </div>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-primary/20 bg-primary/[0.08]">
                <ShieldCheck className="h-[18px] w-[18px] text-primary" />
              </div>
            </div>

            <div className="mt-4 divide-y divide-white/[0.05] overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.02]">
              <InfoRow
                label="LAN address"
                value={session ? `${session.lanIp}:${session.httpsPort}` : "Starting…"}
                onCopy={() => void handleCopy("lan", session ? `${session.lanIp}:${session.httpsPort}` : "")}
                copied={copied === "lan"}
              />
              <InfoRow
                label="HTTP relay"
                value={session ? `:${session.httpPort}` : "—"}
                onCopy={() => void handleCopy("http", session ? String(session.httpPort) : "")}
                copied={copied === "http"}
              />
              <InfoRow
                label="Pairing code"
                value={session?.pairingCode ?? "······"}
                accent
                onCopy={() => void handleCopy("code", session?.pairingCode ?? "")}
                copied={copied === "code"}
              />
            </div>

            <Button variant="secondary" size="sm" className="mt-3.5 h-9 w-full" onClick={() => void openLocal()}>
              <ExternalLink className="h-3.5 w-3.5" />
              Open phone app on this PC
            </Button>

            <p className="mt-3 text-[10.5px] leading-relaxed text-white/30">
              Prefer to type the link yourself? Copy the full pairing URL from the manual tab in the pairing
              dialog.
            </p>
          </section>

          {/* Virtual cam quick status */}
          <section className="panel rounded-[22px] p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.16em] text-white/38 uppercase">
                  Virtual camera
                </div>
                <div className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-white">
                  {session?.virtualCamera.active
                    ? "Broadcasting to apps"
                    : session?.virtualCamera.installed
                      ? "Installed & ready"
                      : "Not set up yet"}
                </div>
              </div>
              <div
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-2xl border",
                  session?.virtualCamera.active
                    ? "border-primary/25 bg-primary/[0.12] text-primary"
                    : "border-white/[0.07] bg-white/[0.03] text-white/40",
                )}
              >
                <MonitorUp className="h-[18px] w-[18px]" />
              </div>
            </div>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/43">
              {session?.virtualCamera.active
                ? "Select “CamDesk Virtual Camera” in Zoom, Meet, Teams, OBS or Discord."
                : "Turn on the virtual camera from Studio or Settings to make your phone appear as a webcam in desktop apps."}
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3.5 h-9 w-full"
              onClick={() => onNavigate("settings")}
            >
              Manage virtual camera
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </section>

          {/* Privacy */}
          <section className="rounded-[22px] border border-primary/[0.14] bg-gradient-to-br from-primary/[0.07] via-white/[0.015] to-transparent p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span className="text-[12.5px] font-semibold text-white">Nothing leaves your network</span>
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-white/45">
              Phone and PC talk directly over your LAN or USB tunnel. There is no account, no cloud relay and no
              analytics — video is processed in memory and never written to disk.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function settingsFacing(facing: string) {
  return facing === "back" ? "Back" : "Front";
}

function InfoRow({
  label,
  value,
  accent,
  onCopy,
  copied,
}: {
  label: string;
  value: string;
  accent?: boolean;
  onCopy: () => void;
  copied: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
      <span className="text-[11px] text-white/38">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className={cn(
            "truncate font-mono text-[11.5px] font-medium",
            accent ? "tracking-[0.14em] text-primary" : "text-white/72",
          )}
        >
          {value}
        </span>
        <button
          onClick={onCopy}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/30 transition-colors hover:bg-white/[0.06] hover:text-white"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
        </button>
      </div>
    </div>
  );
}

function MethodCard({
  icon: Icon,
  title,
  badge,
  description,
  meta,
  action,
  onClick,
}: {
  icon: typeof QrCode;
  title: string;
  badge?: string;
  description: string;
  meta: string[];
  action: string;
  onClick: () => void;
}) {
  return (
    <div className="panel group flex flex-col rounded-[20px] p-4 transition-all duration-200 hover:border-primary/[0.22] hover:bg-white/[0.035]">
      <div className="flex items-start justify-between">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-primary/20 bg-primary/[0.08] transition-transform duration-200 group-hover:scale-105">
          <Icon className="h-[18px] w-[18px] text-primary" strokeWidth={1.8} />
        </div>
        {badge && (
          <span className="rounded-full border border-primary/20 bg-primary/[0.08] px-2 py-0.5 text-[8.5px] font-semibold tracking-[0.11em] text-primary uppercase">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-3.5 text-[13.5px] font-semibold tracking-[-0.01em] text-white">{title}</div>
      <p className="mt-1.5 flex-1 text-[11.5px] leading-relaxed text-white/43">{description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {meta.map((item) => (
          <span
            key={item}
            className="rounded-md border border-white/[0.055] bg-white/[0.025] px-1.5 py-0.5 font-mono text-[9.5px] text-white/38"
          >
            {item}
          </span>
        ))}
      </div>
      <button
        onClick={onClick}
        className="mt-4 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] text-[11.5px] font-medium text-white/70 transition-all duration-200 group-hover:border-primary/25 group-hover:bg-primary/[0.09] group-hover:text-primary"
      >
        {action}
        <ArrowRight className="h-3 w-3" />
      </button>
    </div>
  );
}
