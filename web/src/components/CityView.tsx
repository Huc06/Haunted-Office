"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { buildingExistsAtCommit } from "@/lib/city-timeline-shared";
import { DISTRICTS, type CityData, type CityTraceTask, type DistrictDefinition } from "@/lib/city";
import {
  canPlayDecisionChime,
  decisionNotificationPayload,
  documentTitleForDecisionCount,
  newDecisionGhosts,
  openDecisionGhosts,
} from "@/lib/decision-notifications";
import { focusTargetForDistrict } from "@/lib/district-focus";
import type { CityGhostData, GhostActionResponse } from "@/lib/ghost-data";
import { cityAudio } from "@/lib/city-audio";
import { actionsForGhost, type Ghost, type GhostAction } from "@/lib/ghost";
import { ghostLabel } from "@/lib/ghost-label";
import type { CitySearchResult } from "@/lib/city-search";
import { frameSearchBuilding } from "@/lib/search-framing";
import { nextHeaderOverlay, notificationPermissionLabel, type HeaderOverlay } from "@/lib/header-menu";
import { keeperTourDelays, keeperTourOrder } from "@/lib/keeper-tour";
import GhostPanel, { type InspectorSelection, type PreviewLogEntry } from "./GhostPanel";
import { linkedGhostId } from "@/lib/ghost-link";
import { DecisionInbox } from "./DecisionInbox";
import HowItWorks from "./HowItWorks";
import { CameraRig } from "./city/CameraRig";
import { CityScene } from "./city/CityScene";
import { Dock } from "./city/Dock";
import { KeeperLog } from "./city/KeeperLog";
import { KeeperAsk } from "./city/KeeperAsk";
import {
  buildPositions,
  ghostPosition,
  graveGhostPosition,
  hostForGhost,
  keeperWatchtowerPosition,
  positionForBuilding,
} from "./city/layout";
import { frameWholeCityInViewport, cityFreeViewport } from "./city/viewport-layout";
import { TopBar } from "./city/TopBar";
import { TimeMachine } from "./city/TimeMachine";
import type { CameraFocus, Flight, Position } from "./city/types";

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);

    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return reducedMotion;
}

const INITIAL_DOCK_HEIGHT = 52;

function cityViewport(dockHeight: number, cardOpen = false) {
  if (typeof window === "undefined") {
    return cityFreeViewport({ width: 1440, height: 900, dockHeight, cardOpen });
  }
  return cityFreeViewport({
    width: window.innerWidth,
    height: window.innerHeight,
    dockHeight,
    cardOpen,
  });
}

function viewportAspect(dockHeight = INITIAL_DOCK_HEIGHT) {
  return cityViewport(dockHeight).aspect;
}

function wholeCityFocus(
  city: CityData,
  dockHeight: number,
  key: string,
  leftOverlayOpen = false,
): CameraFocus {
  const viewport = cityViewport(dockHeight, leftOverlayOpen);
  const frame = frameWholeCityInViewport(city.buildings, viewport);
  return { ...frame, key, adjustForLeftOverlay: false };
}

function traceTasksForSelection(
  selection: InspectorSelection | null,
  searchMatch: CitySearchResult | null,
  city: CityData,
): CityTraceTask[] {
  if (selection?.type === "task") return city.trace.tasks.filter((task) => task.id === selection.id && task.file === selection.file);
  if (selection?.type !== "building") return [];
  const building = city.buildings.find((item) => item.id === selection.id);
  if (building?.kind === "code") return city.trace.tasks.filter((task) => task.commit?.files.includes(building.path));
  const requirement = searchMatch?.category === "requirement"
    ? city.trace.requirements.find((item) => item.file === searchMatch.file && item.line === searchMatch.line)
    : undefined;
  return requirement && requirement.file.replace(/\/requirements\.md$/, "") === building?.path
    ? city.trace.tasks.filter((task) => task.file.replace(/\/tasks\.md$/, "/requirements.md") === requirement.file && task.requirements.includes(requirement.number))
    : [];
}

export default function CityView({
  city: initialCity,
  ghostData: initialGhostData,
  documentationUrl,
}: {
  city: CityData;
  ghostData: CityGhostData;
  documentationUrl?: string;
}) {
  const [city, setCity] = useState(initialCity);
  const [timelineIndex, setTimelineIndex] = useState(initialCity.timeline.commits.length);
  const [ghosts, setGhosts] = useState(initialGhostData.ghosts);
  const [connection, setConnection] = useState(initialGhostData.connection);
  const [availabilityNotice, setAvailabilityNotice] = useState(initialGhostData.notice);
  const [inspectorError, setInspectorError] = useState("");
  const [actionProgress, setActionProgress] = useState("");
  const [selection, setSelection] = useState<InspectorSelection | null>(null);
  const [muted, setMuted] = useState(false);
  const [labelsVisible, setLabelsVisible] = useState(true);
  const [fogVisible, setFogVisible] = useState(true);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [headerOverlay, setHeaderOverlay] = useState<HeaderOverlay>(null);
  const inboxOpen = headerOverlay === "inbox";
  const settingsOpen = headerOverlay === "settings";
  const [toastGhost, setToastGhost] = useState<Ghost | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(() => notificationPermissionLabel(undefined));
  const [notificationMessage, setNotificationMessage] = useState("");
  const [keeperOpen, setKeeperOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [timeExpanded, setTimeExpanded] = useState(false);
  const [dockHeight, setDockHeight] = useState(INITIAL_DOCK_HEIGHT);
  const [howItWorksWideOpen, setHowItWorksWideOpen] = useState(false);
  const [canvasAspect, setCanvasAspect] = useState(() => viewportAspect(INITIAL_DOCK_HEIGHT));
  const [focus, setFocus] = useState<CameraFocus>(() => wholeCityFocus(initialCity, INITIAL_DOCK_HEIGHT, "whole"));
  const [focusedDistrictId, setFocusedDistrictId] = useState<DistrictDefinition["id"] | null>(null);
  const [history, setHistory] = useState<PreviewLogEntry[]>([]);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [rescanMessage, setRescanMessage] = useState("");
  const [lastRescanAt, setLastRescanAt] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatch, setSearchMatch] = useState<CitySearchResult | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);
  const observedDecisionIds = useRef(new Set(openDecisionGhosts(initialGhostData.ghosts).map((ghost) => ghost.id)));
  const firstUserGesture = useRef(false);
  const lastChimeAt = useRef<number | null>(null);
  const reducedMotion = useReducedMotion();
  const selectedCommit = city.timeline.commits[timelineIndex];
  const isNow = timelineIndex >= city.timeline.commits.length;
  const displayedCity = isNow
    ? city
    : { ...city, buildings: city.buildings.filter((building) => building.kind === "code" || buildingExistsAtCommit(building.path, selectedCommit)) };
  const activeTraceTasks = traceTasksForSelection(selection, searchMatch, city);
  const displayedGhosts = isNow ? ghosts : [];

  const departedGhosts = ghosts.filter(
    (ghost) => ghost.status === "approved" || ghost.status === "exorcised",
  );
  const buriedGhosts = ghosts.filter((ghost) => ghost.status === "buried");
  const gateGhosts = displayedGhosts.filter(
    (ghost) => ghost.status === "open" && !hostForGhost(ghost, displayedCity.buildings),
  );

  useEffect(() => {
    const updateAspect = () => setCanvasAspect(viewportAspect(dockHeight));
    updateAspect();
    window.addEventListener("resize", updateAspect);
    return () => window.removeEventListener("resize", updateAspect);
  }, [dockHeight]);

  useEffect(() => {
    setFocus((current) =>
      current.key.startsWith("whole") ? wholeCityFocus(city, dockHeight, `whole-${Date.now()}`, howItWorksWideOpen) : current,
    );
  }, [canvasAspect, city, dockHeight, howItWorksWideOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isFormField = target?.matches("input, textarea, select, [contenteditable=true]");

      if (event.key === "/" && !isFormField) {
        event.preventDefault();
        searchInput.current?.focus();
        return;
      }

      if (event.key === "Escape" && searchQuery) {
        setSearchQuery("");
        return;
      }

      if (event.key.toLowerCase() === "h" && !isFormField) {
        setDockCollapsed((collapsed) => !collapsed);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchQuery]);

  useEffect(() => {
    return () => timers.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    if (!("Notification" in window)) return;
    const permission = notificationPermissionLabel(Notification.permission);
    setNotificationPermission(permission);
    setNotificationsEnabled(permission === "allowed");
  }, []);

  const focusWholeCity = useCallback(() => {
    setFocusedDistrictId(null);
    setFocus(wholeCityFocus(city, dockHeight, `whole-${Date.now()}`, howItWorksWideOpen));
  }, [city, dockHeight, howItWorksWideOpen]);

  const selectTimeline = useCallback((index: number) => {
    setTimelineIndex(Math.max(0, Math.min(city.timeline.commits.length, index)));
    setFocusedDistrictId(null);
  }, [city.timeline.commits.length]);

  const playTimeline = useCallback(() => {
    if (reducedMotion || city.timeline.commits.length === 0) return;
    setTimelineIndex((current) => current >= city.timeline.commits.length ? 0 : current + 1);
  }, [city.timeline.commits.length, reducedMotion]);

  const focusDistrict = useCallback((districtId: DistrictDefinition["id"] | "graveyard") => {
    const target = focusTargetForDistrict(districtId);
    setFocusedDistrictId(districtId);
    setFocus({
      ...target,
      key: `${districtId}-${Date.now()}`,
    });
  }, []);

  const select = useCallback(
    (next: InspectorSelection | null, preserveSearchMatch = false) => {
      setSelection(next);
      if (!preserveSearchMatch) setSearchMatch(null);
      if (!next) {
        setFocusedDistrictId(null);
        return;
      }

      if (next.type === "ghost") {
        cityAudio.select();
        const ghost = ghosts.find((item) => item.id === next.id);
        if (!ghost) return;

        setFocus({
          position: ghostPosition(ghost, city.buildings, buildPositions(city.buildings), ghosts),
          distance: 15.5,
          key: `${next.id}-${Date.now()}`,
        });
        return;
      }

      if (next.type === "crew") {
        setFocusedDistrictId("plaza");
        return;
      }

      if (next.type === "building") {
        const building = city.buildings.find((item) => item.id === next.id);
        if (!building) return;
        setFocusedDistrictId(building.district);

        const key = `${next.id}-${Date.now()}`;
        if (preserveSearchMatch) {
          setFocus(frameSearchBuilding({
            target: positionForBuilding(building, city.buildings),
            viewportWidth: typeof window === "undefined" ? 1440 : window.innerWidth,
            aspect: canvasAspect,
            cardOpen: howItWorksWideOpen,
            inspectorOpen: true,
            key,
          }).focus);
          return;
        }

        setFocus({
          position: positionForBuilding(building, city.buildings),
          distance: 16,
          key,
        });
        return;
      }

      if (next.type === "task") {
        const specPath = next.file.replace(/\/tasks\.md$/, "");
        const building = city.buildings.find((item) => item.path === specPath);
        if (!building) return;
        setFocusedDistrictId("planning");
        setFocus({ position: positionForBuilding(building, city.buildings), distance: 16, key: `${next.id}-${Date.now()}` });
        return;
      }

      if (next.type === "district") {
        focusDistrict(next.id as DistrictDefinition["id"]);
      }
    },
    [canvasAspect, city.buildings, focusDistrict, ghosts, howItWorksWideOpen],
  );

  const reviewGhost = useCallback((ghost: Ghost) => {
    setHeaderOverlay(null);
    setToastGhost(null);
    select({ type: "ghost", id: ghost.id });
  }, [select]);

  const enableNotifications = useCallback(async () => {
    if (!("Notification" in window)) {
      setNotificationPermission("not asked");
      setNotificationMessage("Browser notifications are unavailable in this browser.");
      return;
    }
    const permission = await Notification.requestPermission();
    const label = notificationPermissionLabel(permission);
    setNotificationPermission(label);
    setNotificationsEnabled(label === "allowed");
    setNotificationMessage(label === "allowed" ? "Browser notifications are on." : "Browser notifications were not enabled.");
  }, []);

  const acceptGhostPoll = useCallback((data: CityGhostData) => {
    const arriving = newDecisionGhosts(observedDecisionIds.current, data.ghosts);
    for (const ghost of openDecisionGhosts(data.ghosts)) observedDecisionIds.current.add(ghost.id);

    setGhosts(data.ghosts);
    setConnection(data.connection);
    setAvailabilityNotice(data.notice);
    if (!arriving.length) return;

    setToastGhost(arriving[arriving.length - 1] ?? null);
    const now = Date.now();
    if (firstUserGesture.current && canPlayDecisionChime(lastChimeAt.current, now) && !cityAudio.isMuted) {
      cityAudio.decisionChime();
      lastChimeAt.current = now;
    }
    if (!notificationsEnabled || document.visibilityState !== "hidden" || !("Notification" in window)) return;

    for (const ghost of arriving) {
      const payload = decisionNotificationPayload(ghost);
      const notification = new Notification(payload.title, { body: payload.body, tag: payload.tag });
      notification.onclick = () => {
        window.focus();
        reviewGhost(ghost);
        notification.close();
      };
    }
  }, [notificationsEnabled, reviewGhost]);

  useEffect(() => {
    const poll = async () => {
      try {
        const response = await fetch("/api/ghosts", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as CityGhostData;
        if (Array.isArray(data.ghosts) && (data.connection === "real" || data.connection === "local-preview")) {
          acceptGhostPoll(data);
        }
      } catch {
        // Keep the last good record set when a polling request cannot complete.
      }
    };
    const schedule = () => window.setInterval(() => void poll(), document.visibilityState === "visible" ? 3_000 : 15_000);
    let timer = schedule();
    const onVisibilityChange = () => {
      window.clearInterval(timer);
      void poll();
      timer = schedule();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [acceptGhostPoll]);

  useEffect(() => {
    const registerGesture = () => {
      firstUserGesture.current = true;
      cityAudio.arm();
    };
    window.addEventListener("pointerdown", registerGesture, { once: true });
    window.addEventListener("keydown", registerGesture, { once: true });
    return () => {
      window.removeEventListener("pointerdown", registerGesture);
      window.removeEventListener("keydown", registerGesture);
    };
  }, []);

  useEffect(() => {
    document.title = documentTitleForDecisionCount(openDecisionGhosts(ghosts).length);
  }, [ghosts]);

  const chooseSearchResult = useCallback((result: CitySearchResult) => {
    setSearchMatch(result);
    setSearchQuery("");
    select({ type: "building", id: result.buildingId }, true);
  }, [select]);

  // A link from the guard (`?ghost=<id>`) opens that ghost once, as soon as it is loaded.
  const linkedGhostOpened = useRef(false);
  useEffect(() => {
    if (linkedGhostOpened.current) return;
    const id = linkedGhostId(window.location.search, ghosts.map((ghost) => ghost.id));
    if (id === null) return;
    linkedGhostOpened.current = true;
    select({ type: "ghost", id });
  }, [ghosts, select]);

  const startKeeperTour = useCallback((results: CitySearchResult[]) => {
    const ordered = keeperTourOrder(results);
    const delays = keeperTourDelays(ordered.length, reducedMotion);
    setKeeperOpen(false);
    setFocusedDistrictId("docs");
    setFocus({ position: keeperWatchtowerPosition(), distance: 15, key: `keeper-watchtower-${Date.now()}` });
    ordered.forEach((result, index) => {
      const visit = () => {
        setSearchMatch(result);
        select({ type: "building", id: result.buildingId }, true);
      };
      if (delays[index] === 0) visit();
      else timers.current.push(window.setTimeout(visit, delays[index]));
    });
  }, [reducedMotion, select]);

  const completeAction = useCallback((ghost: Ghost, action: GhostAction, reason?: string) => {
    const status =
      action === "approve"
        ? "approved"
        : action === "exorcise"
          ? "exorcised"
          : action === "bury"
            ? "buried"
            : "open";

    setGhosts((current) =>
      current.map((item) =>
        item.id === ghost.id
          ? {
              ...item,
              status,
              reason: action === "bury" ? reason : undefined,
              actions: actionsForGhost(item.type, status),
            }
          : item,
      ),
    );
    setHistory((entries) => [
      {
        id: `${ghost.id}-${Date.now()}`,
        ghostId: ghost.id,
        action: `${action} (local preview)`,
        source: ghost.source,
        reason,
      },
      ...entries,
    ]);
  }, []);

  const previewAction = useCallback(
    (ghost: Ghost, action: GhostAction, reason?: string) => {
      cityAudio.action(action);
      const positions = buildPositions(city.buildings);
      const from = ghostPosition(ghost, city.buildings, positions, ghosts);
      const gatePosition: Position = [-1.7, 1.35, -13.2];
      const reviveTarget = hostForGhost(ghost, city.buildings)
        ? ghostPosition({ ...ghost, status: "open" }, city.buildings, positions, ghosts)
        : gatePosition;
      const to: Position =
        action === "bury"
          ? graveGhostPosition(buriedGhosts.length)
          : action === "revive"
            ? reviveTarget
            : [from[0] + (action === "approve" ? 5 : -5), from[1] + 5, from[2] - 7];

      if (reducedMotion) {
        completeAction(ghost, action, reason);
        return;
      }

      const flight: Flight = {
        ghostId: ghost.id,
        action,
        from,
        to,
        startedAt: performance.now(),
        duration: action === "bury" || action === "revive" ? 780 : 620,
        reason,
      };

      setFlights((current) => [...current.filter((item) => item.ghostId !== ghost.id), flight]);
      const timer = window.setTimeout(() => {
        completeAction(ghost, action, reason);
        setFlights((current) => current.filter((item) => item.ghostId !== ghost.id));
      }, flight.duration);

      timers.current.push(timer);
    },
    [buriedGhosts.length, city.buildings, completeAction, ghosts, reducedMotion],
  );

  const runGhostAction = useCallback(async (ghost: Ghost, action: GhostAction, reason?: string) => {
    setInspectorError("");
    if (connection === "local-preview") {
      previewAction(ghost, action, reason);
      return "Local preview updated. It disappears on reload.";
    }

    setActionProgress(ghost.id);
    try {
      const response = await fetch("/api/ghosts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: ghost.id, action, ...(reason === undefined ? {} : { reason }) }),
      });
      const payload = await response.json() as Partial<GhostActionResponse> & { error?: unknown };
      if (!response.ok || !Array.isArray(payload.ghosts) || payload.connection !== "real") {
        throw new Error(typeof payload.error === "string" ? payload.error : "MCP could not complete this request. Received ghost records were kept.");
      }
      setGhosts(payload.ghosts);
      setConnection("real");
      setAvailabilityNotice(payload.notice);
      return "Shared Ghost record refreshed through MCP.";
    } catch (error) {
      const message = error instanceof Error ? error.message : "MCP could not complete this request. Received ghost records were kept.";
      setInspectorError(message);
      return undefined;
    } finally {
      setActionProgress("");
    }
  }, [connection, previewAction]);

  const rescan = useCallback(async () => {
    setRescanMessage("Rescanning real .kiro items…");

    try {
      const response = await fetch("/api/city", { cache: "no-store" });
      if (!response.ok) throw new Error("request failed");

      const data = await response.json() as { city: CityData } & CityGhostData;
      setCity(data.city);
      setTimelineIndex(data.city.timeline.commits.length);
      setGhosts(data.ghosts);
      setConnection(data.connection);
      setAvailabilityNotice(data.notice);
      const suffix = data.city.buildings.length === 1 ? "" : "s";
      setLastRescanAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setRescanMessage(`Read-only rescan found ${data.city.buildings.length} building${suffix}.`);
    } catch {
      setRescanMessage("Rescan could not reach the server. Nothing was changed.");
    }
  }, []);

  const tabs = [
    {
      id: "city",
      label: "City",
      count: displayedGhosts.filter((ghost) => ghost.status === "open").length,
      onClick: focusWholeCity,
    },
    {
      id: "gate",
      label: "Gate",
      count: gateGhosts.length,
      onClick: () => focusDistrict("gate"),
    },
    {
      id: "graveyard",
      label: "Graveyard",
      count: buriedGhosts.length,
      onClick: () => focusDistrict("graveyard"),
    },
  ];

  return (
    <main
      className="cityShell"
      style={{ "--city-dock-height": `${dockHeight}px` } as CSSProperties}
    >
      <TopBar
        tabs={tabs}
        historyCount={history.length}
        muted={muted}
        searchEntries={city.searchEntries}
        searchInputRef={searchInput}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onChooseSearchResult={chooseSearchResult}
        onOpenKeeper={() => setKeeperOpen(true)}
        onOpenLedger={() => setLedgerOpen(true)}
        onOpenInbox={() => setHeaderOverlay((current) => nextHeaderOverlay(current, "inbox"))}
        decisionCount={openDecisionGhosts(ghosts).length}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setHeaderOverlay((current) => nextHeaderOverlay(current, "settings"))}
        onCloseSettings={() => setHeaderOverlay(null)}
        notificationPermission={notificationPermission}
        onEnableNotifications={() => void enableNotifications()}
        onRescan={rescan}
        lastRescanAt={lastRescanAt}
        onToggleMuted={() => setMuted(cityAudio.toggleMuted())}
      />
      <section className="cityCanvas" aria-label="The Haunted Office city">
        <CityScene
          city={displayedCity}
          ghosts={displayedGhosts}
          selection={selection}
          relations={displayedCity.relations}
          traceTasks={activeTraceTasks}
          labelsVisible={labelsVisible}
          fogVisible={fogVisible}
          focusedDistrictId={focusedDistrictId}
          focus={focus}
          flights={flights}
          reducedMotion={reducedMotion}
          leftOverlayOpen={howItWorksWideOpen}
          onSelect={select}
          onSelectTimeline={selectTimeline}
        />
      </section>
      <p className="availabilityBanner" role="status">{availabilityNotice ?? "Shared MCP records are live."}</p>
      {notificationMessage ? <p className="notificationMessage" role="status">{notificationMessage}</p> : null}
      {toastGhost ? (
        <aside className="decisionToast" role="status" aria-live="polite">
          <div>
            <strong>Kiro needs your decision</strong>
            <span>{ghostLabel(toastGhost)}</span>
            <span>{toastGhost.reason || "No reason recorded."}</span>
          </div>
          <div className="actionRow">
            <button type="button" className="actionButton approve" onClick={() => reviewGhost(toastGhost)}>Review</button>
            <button type="button" className="textButton" onClick={() => setToastGhost(null)} aria-label="Dismiss decision toast">Dismiss</button>
          </div>
        </aside>
      ) : null}
      <p className="srOnly" role="status">
        {`${ghosts.length} ${connection === "local-preview" ? "mock Ghost records loaded for local preview." : "shared Ghost records loaded."} ${rescanMessage}`}
      </p>
      <HowItWorks
        inspectorOpen={selection !== null}
        dockCollapsed={dockCollapsed}
        dockClearance={dockHeight + 60}
        documentationUrl={documentationUrl}
        onWideOpenChange={setHowItWorksWideOpen}
      />
      <Dock
        districts={DISTRICTS}
        collapsed={dockCollapsed}
        labelsVisible={labelsVisible}
        fogVisible={fogVisible}
        timeExpanded={timeExpanded}
        timeMachine={(
          <TimeMachine
            timeline={city.timeline}
            value={timelineIndex}
            reducedMotion={reducedMotion}
            onChange={selectTimeline}
            onPlay={playTimeline}
          />
        )}
        onHeightChange={(height) => setDockHeight((current) => current === height ? current : height)}
        onToggle={() => setDockCollapsed((collapsed) => !collapsed)}
        onToggleTime={() => setTimeExpanded((expanded) => !expanded)}
        onFocusDistrict={focusDistrict}
        onFocusWholeCity={focusWholeCity}
        onToggleLabels={() => setLabelsVisible((visible) => !visible)}
        onToggleFog={() => setFogVisible((visible) => !visible)}
      />
      <footer className="legend">
        <span>
          <i className="swatch open" />
          Open ghosts haunt their source.
        </span>
        <span>
          <i className="swatch gate" />
          Gate ghosts await a building.
        </span>
        <span>
          <i className="swatch buried" />
          Buried ghosts rest in the Graveyard.
        </span>
        <span>{connection === "real" ? "Shared MCP records are live." : "Preview state stays in this tab."}</span>
      </footer>
      {inboxOpen ? (
        <DecisionInbox
          ghosts={openDecisionGhosts(ghosts)}
          actionProgress={actionProgress}
          onAction={runGhostAction}
          onReview={reviewGhost}
          onClose={() => setHeaderOverlay(null)}
        />
      ) : null}
      <GhostPanel
        selection={selection}
        ghosts={displayedGhosts}
        buildings={displayedCity.buildings}
        districts={DISTRICTS}
        crew={city.crew}
        relations={displayedCity.relations}
        searchMatch={searchMatch}
        trace={city.trace}
        history={history}
        connection={connection}
        notice={availabilityNotice}
        error={inspectorError}
        actionProgress={actionProgress}
        asOf={selectedCommit?.shortSha}
        onAction={runGhostAction}
        onSelectRelation={select}
        onClose={() => select(null)}
      />
      {keeperOpen ? <KeeperAsk entries={city.searchEntries} onClose={() => setKeeperOpen(false)} onTour={startKeeperTour} /> : null}
      {ledgerOpen ? (
        <KeeperLog
          buriedGhosts={buriedGhosts}
          departedGhosts={departedGhosts}
          history={history}
          onClose={() => setLedgerOpen(false)}
          onRevive={previewAction}
        />
      ) : null}
    </main>
  );
}

export { CameraRig };
