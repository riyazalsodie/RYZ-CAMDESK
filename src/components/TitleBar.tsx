import { Lock, Minus, Square, X, Copy } from "lucide-react";
import { windowControls } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CamDeskMark } from "./Logo";

const LABELS: Record<Workspace, string> = {
  studio: "Studio",
  devices: "Devices",
  presets: "Scene presets",
  settings: "Settings",
};

export function TitleBar({ workspace, serverRunning }: { workspace: Workspace; serverRunning: boolean }) {
  return (
    <header
      data-tauri-drag-region
      className="titlebar-drag relative z-40 flex h-10 shrink-0 items-center justify-between border-b border-white/[0.055] bg-[#030504]/80 pr-0 pl-4 backdrop-blur-xl"
    >
      <div data-tauri-drag-region className="flex items-center gap-2.5">
        <CamDeskMark size={20} />
        <div data-tauri-drag-region className="flex items-baseline gap-2">
          <span className="text-[12px] font-semibold tracking-[0.2em] text-foreground uppercase">CamDesk</span>
          <span className="text-[11px] text-white/20">/</span>
          <span className="text-[11px] font-medium text-muted-foreground">{LABELS[workspace]}</span>
        </div>
      </div>

      <div className="flex h-full items-center">
        <div className="mr-3 hidden items-center gap-2 rounded-full border border-white/[0.06] bg-white/[0.025] px-2.5 py-1 md:flex">
          <span
            className={cn(
              "relative flex h-1.5 w-1.5 rounded-full",
              serverRunning ? "bg-primary" : "bg-amber-400",
            )}
          >
            {serverRunning && <span className="animate-live-ping absolute inset-0 rounded-full bg-primary" />}
          </span>
          <span className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
            <Lock className="h-2.5 w-2.5" />
            Local · Encrypted
          </span>
        </div>

        <div className="no-drag flex h-full items-stretch">
          <button
            onClick={windowControls.minimize}
            className="flex w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-white/[0.07] hover:text-foreground"
            aria-label="Minimize"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
          <button
            onClick={windowControls.toggleMaximize}
            className="flex w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-white/[0.07] hover:text-foreground"
            aria-label="Maximize"
          >
            {typeof document !== "undefined" && document.fullscreenElement ? (
              <Copy className="h-3 w-3" strokeWidth={1.8} />
            ) : (
              <Square className="h-3 w-3" strokeWidth={1.8} />
            )}
          </button>
          <button
            onClick={windowControls.close}
            className="group flex w-12 items-center justify-center text-muted-foreground transition-colors hover:bg-[#e5484d] hover:text-white"
            aria-label="Close"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}
