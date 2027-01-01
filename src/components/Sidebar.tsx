import {
  BatteryMedium,
  Clapperboard,
  Loader2,
  MonitorUp,
  QrCode,
  Settings,
  Smartphone,
  Sparkles,
  Unplug,
  Usb,
  Wifi,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { isTauri } from "@/lib/api";
import { APP_VERSION, type Workspace } from "@/lib/types";
import { cn, transportLabel } from "@/lib/utils";

interface SidebarProps {
  store: CamDeskStore;
  workspace: Workspace;
  onNavigate: (workspace: Workspace) => void;
  onOpenConnect: () => void;
}

const NAV: { id: Workspace; label: string; icon: typeof Clapperboard }[] = [
  { id: "studio", label: "Studio", icon: Clapperboard },
  { id: "devices", label: "Devices", icon: Smartphone },
  { id: "presets", label: "Presets", icon: Sparkles },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({ store, workspace, onNavigate, onOpenConnect }: SidebarProps) {
  const { device, recent, session, vcamBusy, disconnect, setVirtualCameraEnabled } = store;
  const vcam = session?.virtualCamera;
  const vcamActive = Boolean(vcam?.active);
  const deviceCount = device.connected ? 1 : recent.length;

  return (
    <aside className="flex w-[214px] shrink-0 flex-col border-r border-white/[0.06] bg-[#040705]/80 px-2.5 pt-3.5 pb-3">
      <nav className="flex flex-col gap-0.5">
        {NAV.map((item) => {
          const active = workspace === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={cn(
                "group relative flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                active
                  ? "bg-white/[0.075] text-white"
                  : "text-white/52 hover:bg-white/[0.035] hover:text-white/85",
              )}
            >
              {active && (
                <span className="absolute top-1/2 left-0 h-4 w-[2.5px] -translate-y-1/2 rounded-r-full bg-primary" />
              )}
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  active ? "text-primary" : "text-white/38 group-hover:text-white/65",
                )}
                strokeWidth={1.85}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {item.id === "devices" && device.connected && (
                <span className="flex items-center gap-1 text-[10px] font-medium text-primary">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                  Live
                </span>
              )}
              {item.id === "devices" && !device.connected && deviceCount > 0 && (
                <span className="font-mono text-[10.5px] text-white/35">{deviceCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2 pt-3">
        {/* Connected Phone / Pair Quick Card */}
        <div
          className={cn(
            "rounded-2xl border p-3 transition-colors",
            device.connected
              ? "border-primary/20 bg-primary/[0.055]"
              : "border-white/[0.065] bg-white/[0.02]",
          )}
        >
          {device.connected ? (
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                {device.transport === "usb" ? (
                  <Usb className="h-4 w-4" />
                ) : (
                  <Wifi className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold text-white">{device.name}</div>
                <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-white/48">
                  <span>{transportLabel(device.transport)}</span>
                  {device.battery !== null && (
                    <>
                      <span className="text-white/20">·</span>
                      <BatteryMedium className="h-3 w-3 shrink-0" />
                      <span>{device.battery}%</span>
                    </>
                  )}
                </div>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => void disconnect()}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/38 transition-colors hover:bg-red-500/15 hover:text-red-300"
                    aria-label="Disconnect phone"
                  >
                    <Unplug className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Disconnect phone</TooltipContent>
              </Tooltip>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between text-[11px] text-white/45">
                <span>No phone linked</span>
                {session?.pairingCode && (
                  <span className="font-mono text-[10px] text-white/30">{session.pairingCode}</span>
                )}
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="mt-2.5 h-8 w-full rounded-xl border-primary/20 bg-primary/10 text-[12px] text-primary hover:bg-primary/16 hover:text-primary"
                onClick={onOpenConnect}
              >
                <QrCode className="h-3.5 w-3.5" />
                Pair phone
              </Button>
            </div>
          )}
        </div>

        {/* Virtual Camera Quick Switch */}
        <div className="rounded-2xl border border-white/[0.065] bg-white/[0.02] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl",
                  vcamActive ? "bg-primary/15 text-primary" : "bg-white/[0.05] text-white/45",
                )}
              >
                {vcamBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                ) : (
                  <MonitorUp className="h-3.5 w-3.5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[12px] font-medium text-white/88">Virtual cam</div>
                <div
                  className={cn(
                    "truncate text-[10.5px]",
                    vcamActive ? "text-primary" : vcam?.installed ? "text-white/40" : "text-amber-300/75",
                  )}
                >
                  {vcamActive ? "Live in apps" : vcam?.installed ? "Off" : "Setup needed"}
                </div>
              </div>
            </div>
            <Switch
              checked={vcamActive}
              disabled={vcamBusy}
              onCheckedChange={(checked) => void setVirtualCameraEnabled(checked)}
              aria-label="Toggle virtual camera"
            />
          </div>
        </div>

        <div className="flex items-center justify-between px-1 pt-0.5 text-[10px] text-white/25">
          <span className="truncate font-mono">v{APP_VERSION}</span>
          <span>{isTauri ? "Desktop" : "Preview"}</span>
        </div>
      </div>
    </aside>
  );
}
