import { Lock, Minus, Square, X, Copy } from "lucide-react";
import { windowControls } from "@/lib/api";
import type { Workspace } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CamDeskMark } from "./Logo";

const LABELS: Record<Workspace, string> = {
  studio: "Studio",
  devices: "Devices",
  presets: "Presets",
  settings: "Settings",
};

export function TitleBar({ workspace, serverRunning }: { workspace: Workspace; serverRunning: boolean }) {
  return (
    <header
      data-tauri-drag-region
      className="titlebar-drag relative z-40 flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#040705]/90 pr-0 pl-3.5 backdrop-blur-xl"
    >
      <div data-tauri-drag-region className="flex items-center gap-2">
        <CamDeskMark size={18} />
        <span className="text-[11.5px] font-semibold tracking-[0.16em] text-white/90 uppercase">CamDesk</span>
        <span className="rounded-full border border-primary/25 bg-primary/10 px-1.5 py-px text-[9px] font-semibold tracking-[0.08em] text-primary uppercase">
          Beta
        </span>
        <span className="text-white/20">/</span>
        <span className="text-[11.5px] font-medium text-white/50">{LABELS[workspace]}</span>
      </div>

      <div className="flex h-full items-center">
        <div className="mr-3 hidden items-center gap-1.5 text-[10.5px] text-white/45 md:flex">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              serverRunning ? "bg-primary" : "bg-amber-400",
            )}
          />
          <Lock className="h-2.5 w-2.5 text-white/35" />
          <span>Local network</span>
        </div>

        <div className="no-drag flex h-full items-stretch">
          <button
            onClick={windowControls.minimize}
            className="flex w-10 items-center justify-center text-white/50 transition-colors hover:bg-white/[0.07] hover:text-white"
            aria-label="Minimize"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
          <button
            onClick={windowControls.toggleMaximize}
            className="flex w-10 items-center justify-center text-white/50 transition-colors hover:bg-white/[0.07] hover:text-white"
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
            className="flex w-11 items-center justify-center text-white/50 transition-colors hover:bg-[#e5484d] hover:text-white"
            aria-label="Close"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}
