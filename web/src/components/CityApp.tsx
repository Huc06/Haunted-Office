"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { actionsFor, type Ghost, type GhostAction, type SourceLine } from "@/lib/ghost";
import type { KiroItem } from "@/lib/kiroItem";
import { cityAudio } from "@/city/audio";
import { DISTRICTS, ghostAnchors, layoutBuildings } from "@/city/layout";
import type { CameraFocusRequest, CitySelection, DistrictId, PreviewLogEntry } from "@/city/types";
import { BottomDock } from "./BottomDock";
import { InspectorDrawer } from "./InspectorDrawer";
import { LedgerModal } from "./LedgerModal";
import { TopBar, type TopViewTab } from "./TopBar";
import { ACTION_LABEL } from "./labels";

// WebGL only runs in the browser.
const CityScene = dynamic(() => import("./CityScene"), { ssr: false });

interface CityAppProps {
  items: KiroItem[];
  initialGhosts: Ghost[];
  sources: Record<string, SourceLine>;
}

const STATUS_AFTER: Record<GhostAction, Ghost["status"]> = {
  approve: "approved",
  exorcise: "exorcised",
  bury: "buried",
  revive: "open",
};

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function playFor(action: GhostAction) {
  if (action === "approve") cityAudio.playApprove();
  else if (action === "exorcise") cityAudio.playExorcise();
  else if (action === "bury") cityAudio.playBury();
  else cityAudio.playRevive();
}

export default function CityApp({ items, initialGhosts, sources }: CityAppProps) {
  const router = useRouter();
  const [scanning, startScan] = useTransition();
  const buildings = useMemo(() => layoutBuildings(items), [items]);
  // Actions are a local preview until the MCP server exists (spec task 6).
  // State lives in memory only and resets on reload: nothing is stored.
  const [ghosts, setGhosts] = useState<Ghost[]>(initialGhosts);
  const [log, setLog] = useState<PreviewLogEntry[]>([]);
  const [selection, setSelection] = useState<CitySelection>(null);
  const [activeTab, setActiveTab] = useState<TopViewTab>("overview");
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [muted, setMuted] = useState(false);
  const [focusRequest, setFocusRequest] = useState<CameraFocusRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const anchors = useMemo(() => ghostAnchors(ghosts, buildings), [ghosts, buildings]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const focusCamera = useCallback((x: number, z: number, distance = 25) => {
    setFocusRequest({ x, z, distance, nonce: Date.now() + Math.random() });
  }, []);

  const tabForDistrict = (id: DistrictId): TopViewTab =>
    id === "gate" ? "gate" : id === "graveyard" ? "graveyard" : "overview";

  const handleSelect = useCallback((sel: CitySelection) => {
    cityAudio.playSelect();
    setSelection(sel);
    if (sel?.type === "district") setActiveTab(tabForDistrict(sel.id));
  }, []);

  const jumpDistrict = useCallback(
    (id: DistrictId, distance = 22) => {
      const d = DISTRICTS[id];
      focusCamera(d.centerX, d.centerZ + (id === "gate" ? 1 : 0), distance);
      setSelection({ type: "district", id });
      setActiveTab(tabForDistrict(id));
    },
    [focusCamera],
  );

  const handleSelectTab = useCallback(
    (tab: TopViewTab) => {
      cityAudio.playSelect();
      setActiveTab(tab);
      if (tab === "ledger") {
        setLedgerOpen(true);
        return;
      }
      setLedgerOpen(false);
      if (tab === "overview") focusCamera(0, -1, 35);
      else jumpDistrict(tab, tab === "gate" ? 20 : 21);
    },
    [focusCamera, jumpDistrict],
  );

  const handleAction = useCallback(
    (ghostId: string, action: GhostAction, reason?: string) => {
      const target = ghosts.find((g) => g.id === ghostId);
      if (!target || !target.actions.includes(action)) return;
      if (action === "bury" && !reason) return;
      playFor(action);
      const status = STATUS_AFTER[action];
      setGhosts((prev) =>
        prev.map((g) =>
          g.id === ghostId
            ? {
                ...g,
                status,
                actions: actionsFor(g.type, status),
                reason: action === "bury" ? reason : undefined,
              }
            : g,
        ),
      );
      const note =
        action === "bury"
          ? `Buried with reason: ${reason}`
          : action === "revive"
            ? "Back in the city as an open ghost."
            : `${ACTION_LABEL[action]} from the city.`;
      setLog((prev) => [...prev, { id: `${ghostId}-${Date.now()}`, at: nowHHMM(), ghostId, action, note }]);
      showToast(`${ACTION_LABEL[action]} ${ghostId} (preview, not saved)`);
    },
    [ghosts, showToast],
  );

  const handleRescan = useCallback(() => {
    cityAudio.playScan();
    startScan(() => router.refresh());
  }, [router]);

  // Esc closes the log or the drawer. H toggles the dock.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") {
        if (ledgerOpen) setLedgerOpen(false);
        else setSelection(null);
      } else if (e.key.toLowerCase() === "h" && !ledgerOpen) {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ledgerOpen]);

  const counts = useMemo(() => {
    let open = 0;
    let gate = 0;
    let buried = 0;
    ghosts.forEach((g) => {
      const place = anchors.get(g.id)?.place;
      if (g.status === "open") open++;
      if (place === "gate") gate++;
      if (g.status === "buried") buried++;
    });
    return { open, gate, buried };
  }, [ghosts, anchors]);

  const activeDistrict = selection?.type === "district" ? selection.id : null;

  return (
    <div className="relative w-full h-full flex flex-col bg-[#69ccf7] overflow-hidden select-none">
      <TopBar
        activeTab={activeTab}
        openCount={counts.open}
        gateCount={counts.gate}
        buriedCount={counts.buried}
        logCount={log.length}
        muted={muted}
        scanning={scanning}
        onSelectTab={handleSelectTab}
        onToggleMute={() => setMuted(cityAudio.toggleMute())}
        onRescan={handleRescan}
      />

      <main className="relative flex-1 w-full overflow-hidden">
        <CityScene
          buildings={buildings}
          ghosts={ghosts}
          anchors={anchors}
          selection={selection}
          showLabels={showLabels}
          focusRequest={focusRequest}
          onSelect={handleSelect}
        />

        <div className="pointer-events-none absolute top-3 left-4 z-20 max-w-[320px] px-3 py-2 rounded-xl toy-panel text-[11px] leading-snug">
          <div className="font-extrabold text-[#261708]">
            {buildings.length} {buildings.length === 1 ? "building" : "buildings"} from .kiro/ · {ghosts.length} mock
            ghosts
          </div>
          <div className="text-[#6b4d2b] mt-0.5">
            Preview: actions stay in this tab and reset on reload. They reach the MCP server in spec task 6.
          </div>
        </div>

        {toast && (
          <div
            role="status"
            className="pointer-events-none fixed top-[68px] left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-xl bg-[#493214] border-[3px] border-[#140c04] text-xs font-bold text-[#ffdf24] shadow-[0_4px_0_#140c04] whitespace-nowrap"
          >
            {toast}
          </div>
        )}

        <InspectorDrawer
          selection={selection}
          buildings={buildings}
          ghosts={ghosts}
          anchors={anchors}
          sources={sources}
          onClose={() => setSelection(null)}
          onSelect={handleSelect}
          onAction={handleAction}
        />

        <BottomDock
          collapsed={dockCollapsed}
          showLabels={showLabels}
          activeDistrict={activeDistrict}
          onToggleCollapsed={() => setDockCollapsed((v) => !v)}
          onToggleLabels={() => setShowLabels((v) => !v)}
          onJumpDistrict={(id) => {
            cityAudio.playSelect();
            jumpDistrict(id);
          }}
          onResetCamera={() => {
            setSelection(null);
            setActiveTab("overview");
            focusCamera(0, -1, 35);
          }}
        />
      </main>

      <LedgerModal
        open={ledgerOpen}
        ghosts={ghosts}
        log={log}
        onClose={() => {
          setLedgerOpen(false);
          setActiveTab("overview");
        }}
        onSelectGhost={(id) => setSelection({ type: "ghost", id })}
        onRevive={(id) => handleAction(id, "revive")}
      />
    </div>
  );
}
