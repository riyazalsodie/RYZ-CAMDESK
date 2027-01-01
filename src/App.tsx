import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Toaster } from "sonner";
import { ConnectModal, type ConnectTab } from "@/components/ConnectModal";
import { CamDeskMark } from "@/components/Logo";
import { Sidebar } from "@/components/Sidebar";
import { TitleBar } from "@/components/TitleBar";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useCamDesk } from "@/hooks/useCamDesk";
import type { Workspace } from "@/lib/types";
import { DevicesPage } from "@/pages/DevicesPage";
import { PresetsPage } from "@/pages/PresetsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { StudioPage } from "@/pages/StudioPage";

const MOTION_KEY = "camdesk.reduceMotion";

export default function App() {
  const store = useCamDesk();
  const [workspace, setWorkspace] = useState<Workspace>("studio");
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectTab, setConnectTab] = useState<ConnectTab>("qr");
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MOTION_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
    try {
      localStorage.setItem(MOTION_KEY, reduceMotion ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [reduceMotion]);

  const openConnect = useCallback((tab: ConnectTab = "qr") => {
    setConnectTab(tab);
    setConnectOpen(true);
  }, []);

  useEffect(() => {
    const handler = () => openConnect("qr");
    window.addEventListener("camdesk:open-connect", handler);
    return () => window.removeEventListener("camdesk:open-connect", handler);
  }, [openConnect]);

  if (!store.ready) {
    return (
      <div className="app-shell flex h-screen w-screen flex-col items-center justify-center">
        {store.error ? (
          <div className="panel w-[420px] rounded-3xl p-7 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-red-400/20 bg-red-500/10">
              <AlertCircle className="h-5 w-5 text-red-300" />
            </div>
            <h1 className="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-white">
              CamDesk couldn't start
            </h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/45">
              The local camera service didn't respond. {store.error}
            </p>
            <Button className="mt-5" onClick={() => void store.refresh()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            <div className="relative">
              <div className="absolute inset-0 scale-150 rounded-full bg-primary/20 blur-2xl" />
              <CamDeskMark size={64} className="relative" />
            </div>
            <div className="mt-6 flex items-center gap-2 text-[12px] font-medium tracking-[0.16em] text-white/45 uppercase">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              Warming up your studio
            </div>
            <div className="mt-4 h-[2px] w-40 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={280}>
      <div className="app-shell flex h-screen w-screen flex-col overflow-hidden text-foreground">
        <TitleBar workspace={workspace} serverRunning={Boolean(store.session?.serverRunning)} />

        <div className="flex min-h-0 flex-1">
          <Sidebar
            store={store}
            workspace={workspace}
            onNavigate={setWorkspace}
            onOpenConnect={() => openConnect("qr")}
          />

          <main className="thin-scroll relative min-w-0 flex-1 overflow-y-auto">
            {workspace === "studio" && (
              <StudioPage store={store} onOpenConnect={() => openConnect("qr")} onNavigate={setWorkspace} />
            )}
            {workspace === "devices" && (
              <DevicesPage store={store} onOpenConnect={openConnect} onNavigate={setWorkspace} />
            )}
            {workspace === "presets" && <PresetsPage store={store} onNavigate={setWorkspace} />}
            {workspace === "settings" && (
              <SettingsPage store={store} reduceMotion={reduceMotion} onToggleReduceMotion={setReduceMotion} />
            )}
          </main>
        </div>

        <ConnectModal
          open={connectOpen}
          onOpenChange={setConnectOpen}
          store={store}
          initialTab={connectTab}
          onOpenStudio={() => setWorkspace("studio")}
        />

        <Toaster
          theme="dark"
          position="bottom-right"
          offset={20}
          duration={3400}
          toastOptions={{
            style: {
              fontSize: "12.5px",
            },
          }}
        />
      </div>
    </TooltipProvider>
  );
}
