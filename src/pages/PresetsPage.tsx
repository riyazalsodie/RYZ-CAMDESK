import {
  ArrowRight,
  Briefcase,
  Check,
  Clapperboard,
  Mic,
  Moon,
  Phone,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CamDeskStore } from "@/hooks/useCamDesk";
import { SCENE_PRESETS } from "@/lib/presets";
import { FILTER_LABELS, type FilterKey, type ScenePreset, type Workspace } from "@/lib/types";
import { cn, transportLabel } from "@/lib/utils";

const PRESET_ICONS: Record<string, typeof Phone> = {
  phone: Phone,
  briefcase: Briefcase,
  sparkles: Sparkles,
  clapperboard: Clapperboard,
  moon: Moon,
  mic: Mic,
};

interface PresetsPageProps {
  store: CamDeskStore;
  onNavigate: (workspace: Workspace) => void;
}

export function PresetsPage({ store, onNavigate }: PresetsPageProps) {
  const { settings, device, applyPreset } = store;

  return (
    <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4 px-5 pt-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.025em] text-white">Presets</h1>
          <p className="mt-0.5 text-[12.5px] text-white/45">
            One-click camera setups for calls, streaming, and recording.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11.5px] text-white/45">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              device.connected ? "bg-primary" : "bg-white/25",
            )}
          />
          {device.connected
            ? `Applying live to ${device.name} (${transportLabel(device.transport)})`
            : "Connect a phone to preview live"}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {SCENE_PRESETS.map((preset) => (
          <PresetCard
            key={preset.id}
            preset={preset}
            active={settings.presetId === preset.id}
            onApply={() => void applyPreset(preset)}
            onOpenStudio={() => onNavigate("studio")}
          />
        ))}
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
  const lookName = FILTER_LABELS[(s.filter as FilterKey) ?? "none"] ?? "Original";

  return (
    <div
      className={cn(
        "panel flex flex-col overflow-hidden rounded-2xl transition-colors",
        active ? "border-primary/40" : "hover:border-white/[0.13]",
      )}
    >
      {/* Sleek minimal gradient header */}
      <div
        className="flex h-16 items-center justify-between gap-3 border-b border-white/[0.06] px-4"
        style={{
          background: `linear-gradient(115deg, ${preset.accent}24 0%, ${preset.accent}08 55%, rgba(6,10,8,0.6) 100%)`,
        }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
            style={{
              color: preset.accent,
              backgroundColor: `${preset.accent}1a`,
              borderColor: `${preset.accent}35`,
            }}
          >
            <Icon className="h-4 w-4" strokeWidth={1.9} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[14.5px] font-semibold text-white">{preset.name}</div>
            <div className="truncate text-[11px] text-white/50">{preset.tagline}</div>
          </div>
        </div>
        {active && (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[#04130a]">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        )}
      </div>

      {/* Details */}
      <div className="flex flex-1 flex-col p-4">
        <p className="text-[12px] leading-relaxed text-white/50">{preset.description}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <SpecChip>{s.resolution ?? "1080p"}</SpecChip>
          <SpecChip>{s.fps ?? 30} fps</SpecChip>
          <SpecChip>{s.facing === "back" ? "Back" : "Front"}</SpecChip>
          <SpecChip>{lookName}</SpecChip>
          {s.zoom && s.zoom > 1 ? <SpecChip>{s.zoom}×</SpecChip> : null}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.05] pt-3">
          <span className="truncate text-[10.5px] text-white/35">{preset.bestFor.join(" · ")}</span>
          {active ? (
            <Button size="sm" variant="secondary" className="h-7 shrink-0 px-2.5 text-[11.5px]" onClick={onOpenStudio}>
              Studio
              <ArrowRight className="h-3 w-3" />
            </Button>
          ) : (
            <Button size="sm" className="h-7 shrink-0 px-3 text-[11.5px]" onClick={onApply}>
              Apply
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function SpecChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] text-white/62">
      {children}
    </span>
  );
}
