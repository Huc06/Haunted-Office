import type { RefObject } from "react";
import type { CitySearchEntry } from "@/lib/city";
import type { CitySearchResult } from "@/lib/city-search";
import { CitySearch } from "./CitySearch";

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
  searchEntries: CitySearchEntry[];
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onChooseSearchResult: (result: CitySearchResult) => void;
  onOpenKeeper: () => void;
  onOpenLedger: () => void;
  onOpenInbox: () => void;
  decisionCount: number;
  notificationsEnabled: boolean;
  onEnableNotifications: () => void;
  onRescan: () => void;
  onToggleMuted: () => void;
}

export function TopBar({
  tabs,
  historyCount,
  muted,
  searchEntries,
  searchInputRef,
  searchQuery,
  onSearchQueryChange,
  onChooseSearchResult,
  onOpenKeeper,
  onOpenLedger,
  onOpenInbox,
  decisionCount,
  notificationsEnabled,
  onEnableNotifications,
  onRescan,
  onToggleMuted,
}: TopBarProps) {
  return (
    <header className="topBar">
      <div>
        <p className="eyebrow">Your repo&apos;s unfinished business</p>
        <h1>Haunted Office</h1>
      </div>
      <div className="topSearchActions">
        <CitySearch
          entries={searchEntries}
          inputRef={searchInputRef}
          query={searchQuery}
          onQueryChange={onSearchQueryChange}
          onChoose={onChooseSearchResult}
        />
        <button type="button" className="toolbarButton keeperAskButton" onClick={onOpenKeeper}>Ask the Keeper</button>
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
        <button type="button" className="tabButton" onClick={onOpenInbox} aria-label={`Needs your decision: ${decisionCount} open decision ghosts`}>
          Needs your decision
          <b>{decisionCount}</b>
        </button>
        <button type="button" className="toolbarButton" onClick={onEnableNotifications}>
          {notificationsEnabled ? "Notifications on" : "Notify me"}
        </button>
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
