import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import type { CitySearchEntry } from "@/lib/city";
import type { CitySearchResult } from "@/lib/city-search";
import type { NotificationPermissionLabel } from "@/lib/header-menu";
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
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onCloseSettings: () => void;
  notificationPermission: NotificationPermissionLabel;
  onEnableNotifications: () => void;
  onRescan: () => void | Promise<void>;
  lastRescanAt: string | null;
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
  settingsOpen,
  onToggleSettings,
  onCloseSettings,
  notificationPermission,
  onEnableNotifications,
  onRescan,
  lastRescanAt,
  onToggleMuted,
}: TopBarProps) {
  const settingsControl = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const menuItems = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!settingsOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!settingsControl.current?.contains(event.target as Node)) onCloseSettings();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [onCloseSettings, settingsOpen]);

  const focusMenuItem = (index: number) => {
    const items = menuItems.current.filter((item): item is HTMLButtonElement => item !== null);
    if (!items.length) return;
    items[(index + items.length) % items.length]?.focus();
  };

  const closeSettingsAndRestoreFocus = () => {
    onCloseSettings();
    window.requestAnimationFrame(() => settingsButton.current?.focus());
  };

  const onSettingsKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape" && settingsOpen) {
      event.preventDefault();
      closeSettingsAndRestoreFocus();
    } else if (event.key === "ArrowDown" && settingsOpen) {
      event.preventDefault();
      focusMenuItem(0);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSettingsAndRestoreFocus();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

    const itemIndex = menuItems.current.indexOf(event.target as HTMLButtonElement);
    if (itemIndex < 0) return;
    event.preventDefault();
    focusMenuItem(itemIndex + (event.key === "ArrowDown" ? 1 : -1));
  };

  return (
    <header className="topBar">
      <div>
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
        <button type="button" className="tabButton decisionInboxButton" onClick={onOpenInbox} aria-label={`Needs your decision: ${decisionCount} open decision ghosts`}>
          Needs your decision
          <b>{decisionCount}</b>
        </button>
        <div className="settingsControl" ref={settingsControl}>
          <button
            ref={settingsButton}
            type="button"
            className="toolbarButton settingsButton"
            aria-label="Settings"
            aria-expanded={settingsOpen}
            aria-controls="city-settings-menu"
            onClick={onToggleSettings}
            onKeyDown={onSettingsKeyDown}
          >
            <svg className="settingsGear" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M9.2 3.4h5.6l.7 2.1c.5.2 1 .5 1.4.8l2.1-.5 2.8 4.8-1.5 1.6c.1.5.1 1.1 0 1.6l1.5 1.6-2.8 4.8-2.1-.5c-.4.3-.9.6-1.4.8l-.7 2.1H9.2l-.7-2.1c-.5-.2-1-.5-1.4-.8L5 19.3l-2.8-4.8 1.5-1.6a7.5 7.5 0 0 1 0-1.8L2.2 9.5 5 4.7l2.1.5c.4-.3.9-.6 1.4-.8l.7-2.1Zm2.8 5a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Z" />
            </svg>
            <span>Settings</span>
          </button>
          {settingsOpen ? (
            <div className="settingsMenu" id="city-settings-menu" role="menu" aria-label="City settings" onKeyDown={onMenuKeyDown}>
              <button
                ref={(element) => { menuItems.current[0] = element; }}
                type="button"
                className="settingsMenuItem"
                role="menuitemcheckbox"
                aria-checked={notificationPermission === "allowed"}
                onClick={onEnableNotifications}
              >
                <span>Notifications</span>
                <small>{notificationPermission}</small>
              </button>
              <button
                ref={(element) => { menuItems.current[1] = element; }}
                type="button"
                className="settingsMenuItem"
                role="menuitemcheckbox"
                aria-checked={!muted}
                onClick={onToggleMuted}
              >
                <span>Sound</span>
                <small>{muted ? "off" : "on"}</small>
              </button>
              <button
                ref={(element) => { menuItems.current[2] = element; }}
                type="button"
                className="settingsMenuItem settingsRescanAction"
                role="menuitem"
                onClick={() => void onRescan()}
              >
                <span><strong>Rescan .kiro</strong><small>Read-only server refresh</small></span>
                <small>{lastRescanAt ? `Last rescan: ${lastRescanAt}` : "Not yet rescanned"}</small>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
