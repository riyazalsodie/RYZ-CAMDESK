import { useState } from "react";
import {
  ArrowRight,
  BatteryMedium,
  Cable,
  Check,
  Copy,
  ExternalLink,
  History,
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
import { cn, copyText, formatRelativeTime, platformLabel, transportLabel } from "@/lib/utils";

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
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-5 pt-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.025em] text-white">Devices</h1>
          <p className="mt-0.5 text-[12.5px] text-white/45">Pair a phone and manage your local camera link.</p>
        </div>
        <Button size="sm" className="h-8 px-3.5 text-[12px]" onClick={() => onOpenConnect("qr")}>
          <QrCode className="h-3.5 w-3.5" />
          Pair phone
        </Button>
      </div>

      {/* Active Device */}
      <section className={cn("panel rounded-2xl p-5", device.connected && "border-primary/20")}>
        {device.connected ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  {device.transport === "usb" ? <Usb className="h-5 w-5" /> : <Wifi className="h-5 w-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[16px] font-semibold text-white">{device.name}</span>
                    <Badge variant="default" className="h-5 gap-1.5 px-2 text-[9.5px]">
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      Connected
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[12px] text-white/45">
                    {platformLabel(device.platform)} · {transportLabel(device.transport)}
                    {device.capabilities
                      ? ` · Up to ${device.capabilities.maxWidth}×${device.capabilities.maxHeight} @ ${device.capabilities.maxFps} fps`
                      : ""}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button size="sm" className="h-8 px-3.5 text-[12px]" onClick={() => onNavigate("studio")}>
                  Open Studio
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="secondary" className="h-8 px-3 text-[12px]" onClick={() => void disconnect()}>
                  Disconnect
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <StatBox label="Connection" value={transportLabel(device.transport)} icon={device.transport === "usb" ? Usb : Wifi} />
              <StatBox label="Battery" value={device.battery !== null ? `${device.battery}%` : "—"} icon={BatteryMedium} />
              <StatBox label="Latency" value={stats.latencyMs > 0 ? `${stats.latencyMs} ms` : "—"} icon={ShieldCheck} />
              <StatBox
                label="Resolution"
                value={stats.width > 0 ? `${stats.width}×${stats.height}` : "Waiting…"}
                icon={Smartphone}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-white/45">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[15px] font-semibold text-white">No phone connected</div>
                <div className="mt-0.5 text-[12px] text-white/45">
                  Scan the QR code with the CamDesk Android app or your phone camera.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" className="h-8 px-3.5 text-[12px]" onClick={() => onOpenConnect("qr")}>
                <QrCode className="h-3.5 w-3.5" />
                Pair phone
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="h-8 px-3.5 text-[12px]"
                onClick={() => {
                  connectDemoPhone();
                  toast("Demo feed started");
                  onNavigate("studio");
                }}
              >
                <Play className="h-3 w-3 fill-current text-primary" />
                Try demo
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* How to connect */}
      <section>
        <div className="mb-2 text-[11px] font-medium text-white/45">How to connect</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MethodCard
            icon={QrCode}
            title="Wi-Fi QR"
            tag="Recommended"
            description="Scan once using the CamDesk Android app (best latency) or your phone browser."
            action="Show QR code"
            onClick={() => onOpenConnect("qr")}
          />
          <MethodCard
            icon={Cable}
            title="USB cable"
            tag="Fastest"
            description="Connect Android over USB with ADB for a direct wired link without Wi-Fi."
            action="Set up USB"
            onClick={() => onOpenConnect("usb")}
          />
          <MethodCard
            icon={ExternalLink}
            title="Manual IP"
            description="Type the LAN address and pairing code directly into the app or browser."
            action="View link"
            onClick={() => onOpenConnect("manual")}
          />
        </div>
      </section>

      {/* Bottom 2-column grid */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Recent devices */}
        <section className="panel rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-white">
              <History className="h-3.5 w-3.5 text-white/45" />
              Recent devices
            </div>
            <span className="text-[10.5px] text-white/32">Saved locally</span>
          </div>
          {recent.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-[12px] text-white/38">
              Paired phones will appear here.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {recent.map((item) => (
                <div key={item.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-primary/80">
                    {item.transport === "usb" ? <Usb className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-medium text-white/88">{item.name}</div>
                    <div className="text-[11px] text-white/38">
                      {platformLabel(item.platform)} · {transportLabel(item.transport)}
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-white/32">{formatRelativeTime(item.lastSeen)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Local server */}
        <section className="panel rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Local server
            </div>
            <span className="text-[10.5px] text-white/32">Ready</span>
          </div>
          <div className="panel-soft divide-y divide-white/[0.05] overflow-hidden rounded-xl">
            <InfoRow
              label="LAN IP"
              value={session?.lanIp ?? "—"}
              onCopy={() => void handleCopy("lan", session?.lanIp ?? "")}
              copied={copied === "lan"}
            />
            <InfoRow
              label="App port (HTTP)"
              value={session ? String(session.httpPort) : "—"}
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
          <Button variant="secondary" size="sm" className="mt-3 h-8 w-full text-[12px]" onClick={() => void openLocal()}>
            <ExternalLink className="h-3.5 w-3.5" />
            Open camera on this PC
          </Button>
        </section>
      </div>
    </div>
  );
}

function StatBox({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: typeof Wifi;
}) {
  return (
    <div className="panel-soft rounded-xl px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10.5px] text-white/40">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <div className="mt-1 truncate font-mono text-[13px] font-semibold text-white/90">{value}</div>
    </div>
  );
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
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <span className="text-[11.5px] text-white/42">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className={cn(
            "truncate font-mono text-[11.5px] font-medium",
            accent ? "tracking-[0.14em] text-primary" : "text-white/78",
          )}
        >
          {value}
        </span>
        <button
          onClick={onCopy}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white/32 transition-colors hover:bg-white/[0.06] hover:text-white"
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
  tag,
  description,
  action,
  onClick,
}: {
  icon: typeof QrCode;
  title: string;
  tag?: string;
  description: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <div className="panel flex flex-col rounded-2xl p-4 transition-colors hover:border-white/[0.13]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-4 w-4" strokeWidth={1.9} />
        </div>
        {tag && (
          <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            {tag}
          </span>
        )}
      </div>
      <div className="mt-3 text-[13.5px] font-semibold text-white">{title}</div>
      <p className="mt-1 flex-1 text-[12px] leading-relaxed text-white/45">{description}</p>
      <Button
        size="sm"
        variant="secondary"
        className="mt-3.5 h-8 w-full justify-between px-3 text-[12px]"
        onClick={onClick}
      >
        {action}
        <ArrowRight className="h-3.5 w-3.5 text-white/50" />
      </Button>
    </div>
  );
}
