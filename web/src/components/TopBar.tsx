import { Radar, Volume2, VolumeX } from "lucide-react";

export type TopViewTab = "overview" | "gate" | "graveyard" | "ledger";

interface TopBarProps {
  activeTab: TopViewTab;
  openCount: number;
  gateCount: number;
  buriedCount: number;
  logCount: number;
  muted: boolean;
  scanning: boolean;
  onSelectTab: (tab: TopViewTab) => void;
  onToggleMute: () => void;
  onRescan: () => void;
}

function Tab({
  active,
  onClick,
  label,
  count,
  countColor,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  countColor: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`py-1 border-b-[3px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        active ? "border-[#ffdf24] text-white" : "border-transparent text-[#e9d5b5] hover:text-white"
      }`}
    >
      {label} <span className={`tabular-nums ${countColor}`}>({count})</span>
    </button>
  );
}

export function TopBar({
  activeTab,
  openCount,
  gateCount,
  buriedCount,
  logCount,
  muted,
  scanning,
  onSelectTab,
  onToggleMute,
  onRescan,
}: TopBarProps) {
  return (
    <header className="relative z-20 flex items-center justify-between gap-8 px-5 py-2.5 bg-[#493214] border-b-[3px] border-[#140c04]">
      <button
        type="button"
        onClick={() => onSelectTab("overview")}
        className="font-display text-xl font-extrabold text-white arcade-stroke-sm whitespace-nowrap shrink-0 hover:text-[#ffe14d] transition-colors cursor-pointer"
      >
        Haunted Office
      </button>

      <nav className="hidden md:flex items-center gap-6 text-sm font-bold">
        <Tab
          active={activeTab === "overview"}
          onClick={() => onSelectTab("overview")}
          label="City"
          count={openCount}
          countColor="text-[#ffe67a]"
        />
        <Tab
          active={activeTab === "gate"}
          onClick={() => onSelectTab("gate")}
          label="Gate"
          count={gateCount}
          countColor="text-[#ffba42]"
        />
        <Tab
          active={activeTab === "graveyard"}
          onClick={() => onSelectTab("graveyard")}
          label="Graveyard"
          count={buriedCount}
          countColor="text-[#7ee0ff]"
        />
        <Tab
          active={activeTab === "ledger"}
          onClick={() => onSelectTab("ledger")}
          label="Keeper's log"
          count={logCount}
          countColor="text-[#8df784]"
        />
      </nav>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? "Turn sound on" : "Turn sound off"}
          title={muted ? "Turn sound on" : "Turn sound off"}
          className="p-2 rounded-lg bg-[#63441b] border-2 border-[#140c04] text-[#fff9ed] hover:bg-[#775222] transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onRescan}
          disabled={scanning}
          title="Read the repo's .kiro/ folder again"
          className="arcade-btn-gold inline-flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-extrabold arcade-stroke-sm whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70"
        >
          <Radar className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
          <span>{scanning ? "Scanning..." : "Rescan .kiro/"}</span>
        </button>
      </div>
    </header>
  );
}
