interface CityTab {
  id: string;
  label: string;
  count: number;
  onClick: () => void;
}

interface TopBarProps {
  tabs: CityTab[];
  historyCount: number;
  muted: boolean;
  onOpenLedger: () => void;
  onRescan: () => void;
  onToggleMuted: () => void;
}

export function TopBar({
  tabs,
  historyCount,
  muted,
  onOpenLedger,
  onRescan,
  onToggleMuted,
}: TopBarProps) {
  return (
    <header className="topBar">
      <div>
        <p className="eyebrow">Your repo&apos;s unfinished business</p>
        <h1>Haunted Office</h1>
      </div>
      <div className="topActions">
        <nav className="cityTabs" aria-label="City views">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" className="tabButton" onClick={tab.onClick}>
              {tab.label}
              <b>{tab.count}</b>
            </button>
          ))}
          <button type="button" className="tabButton" onClick={onOpenLedger}>
            Keeper&apos;s log
            <b>{historyCount}</b>
          </button>
        </nav>
        <button type="button" className="toolbarButton" onClick={onRescan}>
          Rescan .kiro
        </button>
        <button type="button" className="toolbarButton" onClick={onToggleMuted}>
          {muted ? "Sound off" : "Sound on"}
        </button>
      </div>
    </header>
  );
}
