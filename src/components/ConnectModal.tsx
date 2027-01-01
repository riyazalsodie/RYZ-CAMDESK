import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Cable,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Lock,
  MonitorUp,
  QrCode,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Usb,
  Wifi,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { CamDeskMark } from "@/components/Logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { api } from "@/lib/api";
import type { AdbResult } from "@/lib/types";
import { cn, copyText, platformLabel, transportLabel } from "@/lib/utils";

export type ConnectTab = "qr" | "usb" | "manual";

interface ConnectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  store: CamDeskStore;
  onOpenStudio: () => void;
  initialTab?: ConnectTab;
}

const TABS: { id: ConnectTab; label: string; icon: typeof QrCode }[] = [
  { id: "qr", label: "Scan QR", icon: QrCode },
  { id: "usb", label: "USB cable", icon: Usb },
  { id: "manual", label: "Manual link", icon: ExternalLink },
];

const RIGHT_PANEL: Record<
  ConnectTab,
  {
    title: string;
    subtitle: string;
    steps: { title: string; body: string; icon: typeof QrCode }[];
  }
> = {
  qr: {
    title: "Three taps to go live",
    subtitle: "No app store. No account. No cables needed.",
    steps: [
      {
        title: "Scan the QR code",
        body: "Open your phone camera and point it at the code. CamDesk Camera opens instantly in your browser.",
        icon: ScanLine,
      },
      {
        title: "Approve camera access",
        body: "Tap Allow camera. On the first visit, also accept the private certificate notice so the browser unlocks HD capture.",
        icon: ShieldCheck,
      },
      {
        title: "You're live",
        body: "Your phone appears here automatically. Fine-tune lens, quality, filters and fps from Studio in real time.",
        icon: MonitorUp,
      },
    ],
  },
  usb: {
    title: "Wired, fast, automatic",
    subtitle: "Android phone + one USB cable",
    steps: [
      {
        title: "Enable USB debugging",
        body: "Turn on Developer options → USB debugging on your Android phone, then connect it with a data cable.",
        icon: Usb,
      },
      {
        title: "Unlock and allow",
        body: "Keep the phone unlocked and approve the “Allow USB debugging?” prompt on its screen.",
        icon: ShieldCheck,
      },
      {
        title: "Press Connect over USB",
        body: "CamDesk tunnels localhost, opens the secure camera page on your phone and connects in under a second.",
        icon: MonitorUp,
      },
    ],
  },
  manual: {
    title: "Open a private link",
    subtitle: "Any browser on your local Wi-Fi",
    steps: [
      {
        title: "Join the same Wi-Fi",
        body: "Make sure your phone and this PC are on the same network — a 5 GHz band gives the smoothest 60 fps.",
        icon: Wifi,
      },
      {
        title: "Open the link",
        body: "Type the pairing URL in Safari or Chrome, or send it to your phone from the left panel.",
        icon: ExternalLink,
      },
      {
        title: "Allow camera access",
        body: "Accept the private certificate notice once, tap Allow camera, and your phone appears here live.",
        icon: Camera,
      },
    ],
  },
};

export function ConnectModal({ open, onOpenChange, store, onOpenStudio, initialTab = "qr" }: ConnectModalProps) {
  const { session, device, disconnect } = store;
  const [tab, setTab] = useState<ConnectTab>(initialTab);
  const [adbBusy, setAdbBusy] = useState(false);
  const [adbResult, setAdbResult] = useState<AdbResult | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const awaitingConnection = useRef(false);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      awaitingConnection.current = !device.connected;
      setTab(initialTab);
      setAdbResult(null);
      setAdbBusy(false);
    } else {
      awaitingConnection.current = false;
      if (closeTimer.current) {
        window.clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

  useEffect(() => {
    if (open && device.connected && awaitingConnection.current) {
      awaitingConnection.current = false;
      closeTimer.current = window.setTimeout(() => {
        onOpenChange(false);
      }, 2000);
    }
  }, [device.connected, open, onOpenChange]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  const handleCopy = useCallback(async (key: string, value: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopied(key);
      window.setTimeout(() => setCopied((prev) => (prev === key ? null : prev)), 1600);
    } else {
      toast.error("Couldn't copy to clipboard");
    }
  }, []);

  const handleUsb = useCallback(async () => {
    setAdbBusy(true);
    setAdbResult(null);
    try {
      const result = await api.setupAdbReverse();
      setAdbResult(result);
      if (result.ok) {
        toast.success("USB tunnel ready", { description: result.message });
      } else {
        toast.error("USB setup needs attention", { description: result.message });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setAdbResult({ ok: false, devices: [], connectedSerials: [], message });
      toast.error("Couldn't set up USB", { description: message });
    } finally {
      setAdbBusy(false);
    }
  }, []);

  const handleOpenLocal = useCallback(async () => {
    try {
      await api.openPhoneClient("usb");
    } catch (err) {
      toast.error("Couldn't open the browser", {
        description: err instanceof Error ? err.message : String(err),
      });
    }
  }, []);

  const pairingUrl = session?.connectUrl ?? "";
  const manualUrl = session?.connectUrl ?? "";
  const usbUrl = session?.usbUrl ?? "";
  const rightPanel = RIGHT_PANEL[tab];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[900px] gap-0 overflow-hidden rounded-[24px] border-white/[0.09] bg-[#070b08] p-0">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-6 py-5 pr-14">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-primary/20 bg-primary/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <QrCode className="h-[18px] w-[18px] text-primary" />
            </div>
            <div>
              <DialogTitle className="text-[18px] font-semibold tracking-[-0.025em] text-white">
                {device.connected ? "Phone connected" : "Pair your phone"}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-[12px] text-white/42">
                {device.connected
                  ? `${device.name} is streaming to CamDesk over ${transportLabel(device.transport)}.`
                  : "Three ways to connect — pick whichever is fastest for you."}
              </DialogDescription>
            </div>
          </div>
          {session?.serverRunning ? (
            <Badge variant="secondary" className="mt-1 mr-1 hidden h-6 gap-1.5 border-primary/15 bg-primary/[0.06] text-[9px] text-primary sm:flex">
              <span className="h-1 w-1 rounded-full bg-primary" />
              Local server ready
            </Badge>
          ) : (
            <Badge variant="warn" className="mt-1 mr-1 hidden h-6 text-[9px] sm:flex">
              Starting server…
            </Badge>
          )}
        </div>

        {/* Body */}
        <div className="grid min-h-[500px] grid-cols-1 md:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)]">
          {/* Left: pairing controls */}
          <div className="flex flex-col p-5">
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.055] bg-black/35 p-1">
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setTab(item.id)}
                    className={cn(
                      "flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-medium transition-all duration-200",
                      active
                        ? "bg-white/[0.085] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
                        : "text-white/40 hover:text-white/75",
                    )}
                  >
                    <Icon className={cn("h-3.5 w-3.5", active ? "text-primary" : "")} />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {tab === "qr" && (
              <div className="mt-5 flex flex-1 flex-col items-center">
                <div className="relative rounded-[22px] p-[1px]">
                  <div className="absolute inset-0 rounded-[22px] bg-gradient-to-br from-primary/50 via-white/10 to-transparent" />
                  <div className="relative rounded-[21px] bg-[#050806] p-2.5">
                    <div className="relative overflow-hidden rounded-2xl bg-white p-3">
                      {pairingUrl ? (
                        <QRCodeSVG
                          value={pairingUrl}
                          size={208}
                          level="H"
                          marginSize={1}
                          bgColor="#ffffff"
                          fgColor="#04140b"
                          className="block"
                        />
                      ) : (
                        <div className="flex h-[208px] w-[208px] items-center justify-center">
                          <Loader2 className="h-6 w-6 animate-spin text-[#16a34a]" />
                        </div>
                      )}

                      {/* scan sweep */}
                      <div className="pointer-events-none absolute inset-x-3 top-3 h-[208px] overflow-hidden rounded-lg">
                        <div className="animate-scan-sweep h-[2px] w-full rounded-full bg-gradient-to-r from-transparent via-[#16a34a] to-transparent opacity-70 shadow-[0_0_12px_rgba(22,163,74,0.8)]" />
                      </div>

                      {/* center mark */}
                      <div className="absolute top-1/2 left-1/2 flex h-[42px] w-[42px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[12px] border-[3px] border-white bg-[#04140b] shadow-sm">
                        <CamDeskMark size={26} />
                      </div>
                    </div>
                  </div>

                  {/* corner brackets */}
                  <span className="pointer-events-none absolute -top-1.5 -left-1.5 h-5 w-5 rounded-tl-lg border-t-2 border-l-2 border-primary/70" />
                  <span className="pointer-events-none absolute -top-1.5 -right-1.5 h-5 w-5 rounded-tr-lg border-t-2 border-r-2 border-primary/70" />
                  <span className="pointer-events-none absolute -bottom-1.5 -left-1.5 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-primary/70" />
                  <span className="pointer-events-none absolute -right-1.5 -bottom-1.5 h-5 w-5 rounded-br-lg border-r-2 border-b-2 border-primary/70" />
                </div>

                <div className="mt-4 text-center">
                  <div className="text-[13px] font-semibold text-white">Point your phone camera at the code</div>
                  <div className="mt-1 text-[11.5px] text-white/40">
                    Opens CamDesk Camera in Safari or Chrome — nothing to install.
                  </div>
                </div>

                <div className="mt-4 flex w-full items-start gap-2 rounded-xl border border-amber-300/[0.14] bg-amber-300/[0.045] px-3 py-2.5 text-[10.5px] leading-relaxed text-amber-100/60">
                  <Info className="mt-px h-3.5 w-3.5 shrink-0 text-amber-200/70" />
                  <span>
                    First time only: if your browser shows a certificate notice, tap{" "}
                    <span className="font-medium text-amber-100/85">Advanced → Proceed</span>, then allow camera
                    access.
                  </span>
                </div>

                <div className="mt-auto flex w-full items-center justify-between gap-2 pt-4 font-mono text-[10px] text-white/30">
                  <span className="truncate">{pairingUrl.replace(/^https?:\/\//, "") || "preparing tunnel…"}</span>
                  {pairingUrl && (
                    <button
                      onClick={() => void handleCopy("qr-url", pairingUrl)}
                      className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      {copied === "qr-url" ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                      {copied === "qr-url" ? "Copied" : "Copy link"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === "usb" && (
              <div className="mt-5 flex flex-1 flex-col">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-primary/20 bg-primary/[0.08]">
                    <Cable className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <div className="text-[14px] font-semibold tracking-[-0.01em] text-white">
                      Zero-latency wired link
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-white/42">
                      Android + USB cable · around 6 ms latency
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {[
                    { n: "1", text: "Enable USB debugging in Developer options, then plug in your phone." },
                    { n: "2", text: "Unlock the phone and tap Allow on the USB debugging prompt." },
                    { n: "3", text: "Press Connect below — CamDesk opens the camera on your phone automatically." },
                  ].map((step) => (
                    <div key={step.n} className="panel-soft flex items-start gap-2.5 rounded-xl px-3 py-2.5">
                      <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-primary/25 bg-primary/10 font-mono text-[10px] font-semibold text-primary">
                        {step.n}
                      </span>
                      <span className="text-[11.5px] leading-relaxed text-white/58">{step.text}</span>
                    </div>
                  ))}
                </div>

                <Button onClick={() => void handleUsb()} disabled={adbBusy} className="mt-4 h-10 w-full">
                  {adbBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Usb className="h-4 w-4" />}
                  {adbBusy ? "Setting up USB tunnel…" : "Connect over USB"}
                </Button>

                {adbResult && (
                  <div
                    className={cn(
                      "mt-3 rounded-xl border p-3",
                      adbResult.ok
                        ? "border-primary/20 bg-primary/[0.06]"
                        : "border-red-400/20 bg-red-500/[0.055]",
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {adbResult.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      ) : (
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={cn(
                            "text-[11.5px] font-medium",
                            adbResult.ok ? "text-primary" : "text-red-200",
                          )}
                        >
                          {adbResult.ok ? "USB tunnel is ready" : "Couldn't complete USB setup"}
                        </div>
                        <div className="mt-1 text-[10.5px] leading-relaxed break-words text-white/48">
                          {adbResult.message}
                        </div>
                        {adbResult.devices.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {adbResult.devices.map((dev) => (
                              <span
                                key={dev.serial}
                                className="rounded-md border border-white/[0.07] bg-black/25 px-1.5 py-0.5 font-mono text-[9.5px] text-white/45"
                              >
                                {dev.model || dev.serial} · {dev.state}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {adbResult?.ok && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-black/25 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-white/38">{usbUrl}</span>
                    <button
                      onClick={() => void handleCopy("usb-url", usbUrl)}
                      className="flex shrink-0 items-center gap-1 text-[10.5px] text-white/45 hover:text-white"
                    >
                      {copied === "usb-url" ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
                      {copied === "usb-url" ? "Copied" : "Copy"}
                    </button>
                  </div>
                )}

                <p className="mt-auto pt-4 text-[10.5px] leading-relaxed text-white/30">
                  Uses ADB port reverse on <span className="font-mono text-white/45">localhost</span>, so the
                  phone browser treats the page as secure — no certificate warning and no Wi-Fi required. iPhone
                  users: use the QR or manual link over Wi-Fi.
                </p>
              </div>
            )}

            {tab === "manual" && (
              <div className="mt-5 flex flex-1 flex-col">
                <div className="text-[14px] font-semibold tracking-[-0.01em] text-white">Open it your way</div>
                <div className="mt-1 text-[11.5px] leading-relaxed text-white/42">
                  Type the link on your phone, send it to yourself, or test the camera right here on this PC.
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <div className="mb-1.5 text-[9.5px] font-semibold tracking-[0.15em] text-white/35 uppercase">
                      Phone link · same Wi-Fi
                    </div>
                    <div className="panel-soft flex items-center gap-2 rounded-xl py-2.5 pr-1.5 pl-3">
                      <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-white/68">
                        {manualUrl || "starting local server…"}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => void handleCopy("manual-url", manualUrl)}
                        aria-label="Copy phone link"
                      >
                        {copied === "manual-url" ? (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <div className="mb-1.5 text-[9.5px] font-semibold tracking-[0.15em] text-white/35 uppercase">
                        Pairing code
                      </div>
                      <button
                        onClick={() => void handleCopy("code", session?.pairingCode ?? "")}
                        className="panel-soft flex h-[42px] w-full items-center justify-between rounded-xl px-3 transition-colors hover:border-white/[0.12]"
                      >
                        <span className="font-mono text-[16px] font-semibold tracking-[0.18em] text-primary">
                          {session?.pairingCode ?? "······"}
                        </span>
                        {copied === "code" ? (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-white/35" />
                        )}
                      </button>
                    </div>
                    <div>
                      <div className="mb-1.5 text-[9.5px] font-semibold tracking-[0.15em] text-white/35 uppercase">
                        USB loopback
                      </div>
                      <button
                        onClick={() => void handleCopy("usb-loop", usbUrl)}
                        className="panel-soft flex h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 transition-colors hover:border-white/[0.12]"
                      >
                        <span className="truncate font-mono text-[10px] text-white/60">{usbUrl || "—"}</span>
                        {copied === "usb-loop" ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0 text-white/35" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <Button variant="secondary" className="mt-4 h-10 w-full" onClick={() => void handleOpenLocal()}>
                  <ExternalLink className="h-4 w-4" />
                  Open camera app on this PC
                </Button>

                <div className="mt-4 space-y-2.5 rounded-xl border border-white/[0.055] bg-white/[0.018] p-3">
                  {[
                    "Connect your phone to the same Wi-Fi network as this PC.",
                    "Open the link in Safari or Chrome on your phone.",
                    "Accept the certificate notice if shown, then allow camera access.",
                  ].map((line, index) => (
                    <div key={line} className="flex items-start gap-2 text-[11px] leading-relaxed text-white/48">
                      <span className="mt-0.5 font-mono text-[9.5px] font-semibold text-primary/70">0{index + 1}</span>
                      {line}
                    </div>
                  ))}
                </div>

                <p className="mt-auto pt-4 text-[10.5px] leading-relaxed text-white/30">
                  Tip: the loopback link only works on the PC itself unless you set up the USB tunnel first.
                </p>
              </div>
            )}
          </div>

          {/* Right: status / steps */}
          <div className="relative flex flex-col overflow-hidden border-t border-white/[0.06] bg-[#080d0a] p-5 md:border-t-0 md:border-l">
            <div className="dot-grid pointer-events-none absolute inset-0 opacity-[0.25] [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_68%)]" />
            <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-primary/[0.11] blur-[80px]" />

            {device.connected ? (
              <div className="relative flex flex-1 flex-col items-center justify-center text-center">
                <div className="relative flex h-24 w-24 items-center justify-center">
                  <span className="absolute inset-0 rounded-full border border-primary/20" />
                  <span className="absolute inset-2 rounded-full border border-dashed border-primary/30" />
                  <span className="animate-ring-sweep absolute inset-0 rounded-full border-t-2 border-primary/70" />
                  <span className="absolute inset-5 rounded-full bg-primary/15 blur-md" />
                  <CheckCircle2 className="relative h-10 w-10 text-primary" strokeWidth={1.7} />
                </div>

                <Badge variant="default" className="mt-5 h-6 gap-1.5 px-2.5 text-[9px]">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />
                    <span className="relative h-1.5 w-1.5 rounded-full bg-primary" />
                  </span>
                  Live camera
                </Badge>

                <h3 className="mt-3 text-[23px] font-semibold tracking-[-0.03em] text-white">
                  {device.name} is connected
                </h3>
                <p className="mt-2 max-w-[330px] text-[12.5px] leading-relaxed text-white/48">
                  Your phone is now a studio camera. Switch lenses, resolution, frame rate and looks from Studio —
                  changes apply in real time.
                </p>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <span className="flex h-7 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 text-[10.5px] text-white/55">
                    {device.transport === "usb" ? (
                      <Usb className="h-3 w-3 text-primary" />
                    ) : (
                      <Wifi className="h-3 w-3 text-primary" />
                    )}
                    {transportLabel(device.transport)}
                  </span>
                  <span className="flex h-7 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 text-[10.5px] text-white/55">
                    <Smartphone className="h-3 w-3 text-primary" />
                    {platformLabel(device.platform)}
                  </span>
                  {device.battery !== null && (
                    <span className="flex h-7 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 font-mono text-[10.5px] text-white/55">
                      {device.battery}% battery
                    </span>
                  )}
                </div>

                <div className="mt-6 flex w-full max-w-[300px] flex-col gap-2">
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenStudio();
                    }}
                  >
                    Open Studio
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button size="lg" variant="ghost" className="w-full" onClick={() => void disconnect()}>
                    Disconnect phone
                  </Button>
                </div>

                <div className="mt-5 flex items-center gap-1.5 text-[10.5px] text-white/28">
                  <span className="h-1 w-1 rounded-full bg-primary/70" />
                  This dialog closes automatically in a moment
                </div>
              </div>
            ) : (
              <div className="relative flex flex-1 flex-col">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                      {rightPanel.title}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-white/40">{rightPanel.subtitle}</div>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.03]">
                    <Camera className="h-4 w-4 text-primary" />
                  </div>
                </div>

                <div className="relative mt-5 space-y-0">
                  <div className="absolute top-9 bottom-9 left-[19px] w-px bg-gradient-to-b from-primary/40 via-white/[0.08] to-transparent" />
                  {rightPanel.steps.map((step, index) => {
                    const Icon = step.icon;
                    const n = index + 1;
                    return (
                      <div key={step.title} className="relative flex gap-3.5 pb-5 last:pb-0">
                        <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-primary/20 bg-[#0a130d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                          <Icon className="h-[17px] w-[17px] text-primary" strokeWidth={1.8} />
                          <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary font-mono text-[9px] font-bold text-[#04130a]">
                            {n}
                          </span>
                        </div>
                        <div className="pt-0.5">
                          <div className="text-[13px] font-semibold text-white/90">{step.title}</div>
                          <div className="mt-1 max-w-[340px] text-[11.5px] leading-relaxed text-white/43">
                            {step.body}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-auto rounded-2xl border border-primary/[0.14] bg-gradient-to-br from-primary/[0.075] via-primary/[0.02] to-transparent p-3.5">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
                      <Lock className="h-3.5 w-3.5 text-primary" />
                    </div>
                    <div className="text-[12.5px] font-semibold text-white">Private by design</div>
                    <div className="ml-auto flex items-center gap-1.5 font-mono text-[9px] tracking-tight text-white/30">
                      <span className="h-1 w-1 rounded-full bg-primary" />
                      TLS 1.3 · LAN
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/45">
                    Video travels directly from your phone to this PC over your local network, encrypted in transit.
                    Nothing is uploaded, recorded or relayed through a cloud.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
