import {
  BatteryMedium,
  Clapperboard,
  Loader2,
  MonitorUp,
  QrCode,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Unplug,
  Usb,
  Wifi,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { isTauri } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import { cn, transportLabel } from "@/lib/utils";

interface SidebarProps {
  store: CamDeskStore;
  workspace: Workspace;
  onNavigate: (workspace: Workspace) => void;
  onOpenConnect: () => void;
}

const NAV: { id: Workspace; label: string; icon: typeof Clapperboard; hint: string }[] = [
  { id: "studio", label: "Studio", icon: Clapperboard, hint: "Live camera workspace" },
  { id: "devices", label: "Devices", icon: Smartphone, hint: "Pair and manage phones" },
  { id: "presets", label: "Scene presets", icon: Sparkles, hint: "One-click looks" },
  { id: "settings", label: "Settings", icon: SlidersHorizontal, hint: "Preferences & driver" },
];

function SignalBars({ level = 4 }: { level?: number }) {
  return (
    <div className="flex h-3.5 items-end gap-[2px]">
      {[1, 2, 3, 4].map((bar) => (
        <span
          key={bar}
          className={cn(
            "w-[2.5px] rounded-full transition-colors",
            bar <= level ? "bg-primary" : "bg-white/15",
          )}
          style={{ height: `${bar * 3 + 2}px` }}
        />
      ))}
    </div>
  );
}

export function Sidebar({ store, workspace, onNavigate, onOpenConnect }: SidebarProps) {
  const { device, recent, session, demoFeed, vcamBusy, disconnect, setVirtualCameraEnabled } = store;
  const vcam = session?.virtualCamera;
  const vcamActive = Boolean(vcam?.active);
  const deviceCount = device.connected ? 1 : recent.length;

  return (
    <aside className="flex w-[238px] shrink-0 flex-col border-r border-white/[0.055] bg-[#040705]/65 px-3 pt-4 pb-3">
      <div className="px-2.5 pb-2 text-[10px] font-semibold tracking-[0.18em] text-white/32 uppercase">
        Workspace
      </div>

      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const active = workspace === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={cn(
                "group relative flex h-[42px] items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                active
                  ? "border border-primary/[0.16] bg-gradient-to-r from-primary/[0.13] via-primary/[0.045] to-transparent text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                  : "border border-transparent text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
              )}
            >
              {active && (
                <span className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary shadow-[0_0_12px_rgba(110,242,138,0.8)]" />
              )}
              <Icon
                className={cn(
                  "h-[17px] w-[17px] transition-colors",
                  active ? "text-primary" : "text-white/40 group-hover:text-white/70",
                )}
                strokeWidth={1.8}
              />
              <span className="flex-1">{item.label}</span>
              {item.id === "devices" && device.connected && (
                <span className="flex items-center gap-1.5 rounded-full bg-primary/12 px-2 py-0.5 text-[9px] font-semibold tracking-[0.1em] text-primary uppercase">
                  <span className="h-1 w-1 rounded-full bg-primary" />
                  Live
                </span>
              )}
              {item.id === "devices" && !device.connected && deviceCount > 0 && (
                <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-white/50">
                  {deviceCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-5 px-1">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.055] bg-white/[0.022] p-3.5">
          <div className="dot-grid-green pointer-events-none absolute -top-5 -right-4 h-24 w-24 opacity-[0.22] [mask-image:radial-gradient(circle_at_center,black,transparent_72%)]" />
          <div className="mb-2 flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
              <Usb className="h-3 w-3 text-primary" />
            </div>
            <span className="text-[10px] font-semibold tracking-[0.16em] text-white/50 uppercase">Pro tip</span>
          </div>
          <p className="text-[12px] leading-[1.55] text-white/62">
            Plug in with USB for a <span className="font-medium text-primary">6 ms</span> wired link — no Wi-Fi
            needed.
          </p>
        </div>
      </div>

      <div className="mt-auto space-y-2.5 pt-3">
        {/* Phone link */}
        <div
          className={cn(
            "relative overflow-hidden rounded-2xl border p-3.5 transition-colors",
            device.connected
              ? "border-primary/[0.18] bg-gradient-to-b from-primary/[0.075] to-white/[0.018]"
              : "border-white/[0.065] bg-white/[0.024]",
          )}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-[0.16em] text-white/40 uppercase">Phone link</span>
            {device.connected ? (
              <Badge variant="default" className="h-[19px] gap-1 px-2 text-[9px]">
                <span className="h-1 w-1 rounded-full bg-primary" />
                {transportLabel(device.transport)}
              </Badge>
            ) : demoFeed ? (
              <Badge variant="warn" className="h-[19px] px-2 text-[9px]">
                Demo feed
              </Badge>
            ) : (
              <span className="flex items-center gap-1.5 text-[10px] font-medium text-white/35">
                <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
                Standby
              </span>
            )}
          </div>

          {device.connected ? (
            <>
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
                  {device.transport === "usb" ? (
                    <Usb className="h-4 w-4 text-primary" />
                  ) : (
                    <Wifi className="h-4 w-4 text-primary" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold tracking-[-0.01em] text-white">
                    {device.name}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="capitalize">{device.facing}</span>
                    {device.battery !== null && (
                      <>
                        <span className="text-white/20">·</span>
                        <BatteryMedium className="h-3 w-3 shrink-0" />
                        <span className="tabular">{device.battery}%</span>
                      </>
                    )}
                  </div>
                </div>
                <SignalBars level={device.transport === "usb" ? 4 : 3} />
              </div>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-8 flex-1 text-[12px]"
                  onClick={() => onNavigate("devices")}
                >
                  Manage device
                </Button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-white/45 hover:bg-red-500/10 hover:text-red-300"
                      onClick={() => void disconnect()}
                      aria-label="Disconnect phone"
                    >
                      <Unplug className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Disconnect phone</TooltipContent>
                </Tooltip>
              </div>
            </>
          ) : (
            <>
              <p className="text-[12.5px] leading-snug font-medium text-white/85">No phone paired</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
                Scan once. Your camera is live in seconds.
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-3 h-8 w-full border-primary/20 bg-primary/[0.08] text-primary hover:border-primary/30 hover:bg-primary/[0.13] hover:text-primary"
                onClick={onOpenConnect}
              >
                <QrCode className="h-3.5 w-3.5" />
                Pair a phone
                <span className="ml-auto rounded border border-white/10 bg-black/30 px-1.5 py-0.5 font-mono text-[9px] text-white/40">
                  {session?.pairingCode ?? "······"}
                </span>
              </Button>
            </>
          )}
        </div>

        {/* Virtual camera */}
        <div className="rounded-2xl border border-white/[0.065] bg-white/[0.024] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-white/40 uppercase">
              <MonitorUp className="h-3 w-3" />
              Virtual camera
              {vcamBusy && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
            </span>
            <Switch
              checked={vcamActive}
              disabled={vcamBusy}
              onCheckedChange={(checked) => void setVirtualCameraEnabled(checked)}
              aria-label="Toggle virtual camera"
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={cn(
                "relative h-1.5 w-1.5 shrink-0 rounded-full",
                vcamActive ? "bg-primary" : vcam?.installed ? "bg-white/40" : "bg-amber-400/80",
              )}
            >
              {vcamActive && <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />}
            </span>
            <span className={cn("text-[12px] font-medium", vcamActive ? "text-primary" : "text-white/75")}>
              {vcamActive ? "On air in your apps" : vcam?.installed ? "Ready to go live" : "One-time setup needed"}
            </span>
          </div>
          <p className="mt-1.5 pl-3.5 font-mono text-[10px] tracking-tight text-white/32">
            {vcam?.name ?? "CamDesk Virtual Camera"}
          </p>
        </div>

        <div className="flex items-center justify-between px-1.5 pt-0.5 text-[10px] text-white/25">
          <span>CamDesk v1.0</span>
          <span className="flex items-center gap-1.5">
            <span className={cn("h-1 w-1 rounded-full", isTauri ? "bg-primary/70" : "bg-amber-400/70")} />
            {isTauri ? "Desktop" : "Web preview"}
          </span>
        </div>
      </div>
    </aside>
  );
}
