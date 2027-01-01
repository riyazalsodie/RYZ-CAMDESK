import {
  ArrowRight,
  Briefcase,
  Check,
  Clapperboard,
  Mic,
  Moon,
  Phone,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { SCENE_PRESETS } from "@/lib/presets";
import type { ScenePreset, Workspace } from "@/lib/types";
import { cn, transportLabel } from "@/lib/utils";

const PRESET_ICONS: Record<string, typeof Phone> = {
  phone: Phone,
  briefcase: Briefcase,
  sparkles: Sparkles,
  clapperboard: Clapperboard,
  moon: Moon,
  mic: Mic,
};

const PRESET_BACKDROPS: Record<string, string> = {
  quickcall:
    "radial-gradient(140% 120% at 18% 10%, rgba(110,242,138,0.5), transparent 55%), radial-gradient(100% 100% at 90% 95%, rgba(45,150,100,0.5), transparent 60%), linear-gradient(135deg,#0b1b12,#040806)",
  boardroom:
    "radial-gradient(120% 110% at 80% 0%, rgba(94,234,212,0.42), transparent 55%), linear-gradient(140deg,#0b1b21 0%,#07100f 55%,#030606)",
  creator:
    "radial-gradient(100% 100% at 10% 0%, rgba(184,243,90,0.65), transparent 58%), radial-gradient(100% 100% at 95% 100%, rgba(244,114,182,0.5), transparent 55%), linear-gradient(135deg,#10210d,#06110b)",
  cinema:
    "radial-gradient(110% 110% at 15% 10%, rgba(251,191,36,0.5), transparent 54%), radial-gradient(120% 120% at 90% 95%, rgba(20,130,140,0.65), transparent 58%), linear-gradient(135deg,#0c1f22,#140d07)",
  lowlight:
    "radial-gradient(110% 110% at 20% 0%, rgba(167,139,250,0.55), transparent 56%), radial-gradient(100% 100% at 95% 100%, rgba(76,29,149,0.55), transparent 60%), linear-gradient(135deg,#120d24,#050610)",
  podcast:
    "radial-gradient(110% 110% at 80% 0%, rgba(251,146,60,0.55), transparent 55%), radial-gradient(100% 100% at 10% 100%, rgba(190,60,60,0.32), transparent 55%), linear-gradient(135deg,#22120a,#0b0705)",
};

interface PresetsPageProps {
  store: CamDeskStore;
  onNavigate: (workspace: Workspace) => void;
}

export function PresetsPage({ store, onNavigate }: PresetsPageProps) {
  const { settings, device, applyPreset } = store;

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col px-5 pt-4 pb-6 xl:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] text-white">Scene presets</h1>
            <Badge variant="default" className="h-[21px] gap-1.5 px-2 text-[9px]">
              <Wand2 className="h-2.5 w-2.5" />
              One-click tuning
            </Badge>
          </div>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            Studio-tuned recipes for calls, streaming and recording. Apply one and every control updates live.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2 text-[11px] text-white/45">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              device.connected ? "bg-primary shadow-[0_0_8px_rgba(110,242,138,0.8)]" : "bg-white/25",
            )}
          />
          {device.connected
            ? `Live tuning ${device.name} over ${transportLabel(device.transport)}`
            : "Presets will apply the moment a phone connects"}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {SCENE_PRESETS.map((preset) => {
          const active = settings.presetId === preset.id;
          return (
            <PresetCard
              key={preset.id}
              preset={preset}
              active={active}
              onApply={() => void applyPreset(preset)}
              onOpenStudio={() => onNavigate("studio")}
            />
          );
        })}
      </div>
    </div>
  );
}

function PresetCard({
  preset,
  active,
  onApply,
  onOpenStudio,
}: {
  preset: ScenePreset;
  active: boolean;
  onApply: () => void;
  onOpenStudio: () => void;
}) {
  const Icon = PRESET_ICONS[preset.icon] ?? Sparkles;
  const s = preset.settings;
  const fpsLabel = `${s.resolution ?? "1080p"} · ${s.fps ?? 30} fps`;

  return (
    <div
      className={cn(
        "panel group relative flex flex-col overflow-hidden rounded-[22px] p-3 transition-all duration-300",
        active
          ? "border-primary/40 shadow-[0_0_0_1px_rgba(110,242,138,0.16),0_30px_70px_-38px_rgba(0,0,0,0.95),0_0_60px_-24px_rgba(110,242,138,0.5)]"
          : "hover:-translate-y-0.5 hover:border-white/[0.13] hover:shadow-[0_28px_60px_-32px_rgba(0,0,0,0.95)]",
      )}
    >
      {/* Visual */}
      <div
        className="relative h-[126px] overflow-hidden rounded-[16px] ring-1 ring-white/[0.08] ring-inset"
        style={{ background: PRESET_BACKDROPS[preset.id] }}
      >
        <div className="dot-grid absolute inset-0 opacity-[0.28] [mask-image:radial-gradient(ellipse_at_center,black,transparent_85%)]" />
        {/* viewfinder brackets */}
        <span className="absolute top-3 left-3 h-4 w-4 rounded-tl-md border-t-[1.5px] border-l-[1.5px] border-white/45" />
        <span className="absolute top-3 right-3 h-4 w-4 rounded-tr-md border-t-[1.5px] border-r-[1.5px] border-white/45" />
        <span className="absolute bottom-3 left-3 h-4 w-4 rounded-bl-md border-b-[1.5px] border-l-[1.5px] border-white/45" />
        <span className="absolute right-3 bottom-3 h-4 w-4 rounded-br-md border-r-[1.5px] border-b-[1.5px] border-white/45" />

        {/* abstract subject silhouette */}
        <div className="absolute bottom-0 left-1/2 h-[86px] w-[92px] -translate-x-1/2">
          <div className="absolute bottom-[-20px] left-1/2 h-[68px] w-[104px] -translate-x-1/2 rounded-t-[48%] bg-black/38 blur-[0.5px]" />
          <div className="absolute top-[6px] left-1/2 h-[44px] w-[38px] -translate-x-1/2 rounded-[48%] bg-black/42" />
          <div
            className="absolute top-[10px] right-[22px] h-[34px] w-[10px] rounded-full opacity-70 blur-[2px]"
            style={{ background: preset.accent }}
          />
        </div>

        {/* corner overlay chips */}
        <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/[0.14] bg-black/35 px-2.5 py-1 text-[9px] font-semibold tracking-[0.1em] text-white/85 uppercase backdrop-blur-md">
          <span className="h-1 w-1 rounded-full" style={{ backgroundColor: preset.accent }} />
          {preset.name}
        </div>

        <div className="absolute right-3 bottom-3 rounded-md border border-white/[0.12] bg-black/40 px-1.5 py-0.5 font-mono text-[9px] text-white/70 backdrop-blur-md">
          {s.zoom && s.zoom > 1 ? `${s.zoom}× · ` : ""}
          {fpsLabel}
        </div>

      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col px-1.5 pt-3.5 pb-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
              style={{
                color: preset.accent,
                backgroundColor: `${preset.accent}14`,
                borderColor: `${preset.accent}2b`,
              }}
            >
              <Icon className="h-[15px] w-[15px]" strokeWidth={1.9} />
            </div>
            <div>
              <div className="text-[14px] leading-tight font-semibold tracking-[-0.015em] text-white">
                {preset.name}
              </div>
              <div className="mt-0.5 text-[10.5px] text-white/38">{preset.tagline}</div>
            </div>
          </div>
          {active && (
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[#04130a]">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          )}
        </div>

        <p className="mt-3 text-[11.5px] leading-[1.6] text-white/45">{preset.description}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {preset.bestFor.map((tag) => (
            <span
              key={tag}
              className="rounded-md border border-white/[0.06] bg-white/[0.027] px-2 py-0.5 text-[10px] text-white/48"
            >
              {tag}
            </span>
          ))}
        </div>

        <div className="mt-3.5 flex items-center gap-2 border-t border-white/[0.05] pt-3">
          <div className="min-w-0 flex-1 truncate font-mono text-[9.5px] tracking-tight text-white/30">
            {s.mirror ? "MIRROR" : "NORMAL"} · {s.filter?.toUpperCase() ?? "ORIGINAL"} · {s.facing === "back" ? "REAR" : "FRONT"}
          </div>
          {active ? (
            <Button size="sm" variant="secondary" className="h-7 px-2.5 text-[11px]" onClick={onOpenStudio}>
              Open Studio
              <ArrowRight className="h-3 w-3" />
            </Button>
          ) : (
            <Button size="sm" className="h-7 px-3 text-[11px]" onClick={onApply}>
              Apply preset
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
