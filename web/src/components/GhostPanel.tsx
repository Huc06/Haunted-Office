"use client";

import { useEffect, useState } from "react";
import type { CityBuilding, CrewMember, DistrictDefinition } from "@/lib/city";
import { burialReasonError, type GhostConnection } from "@/lib/ghost-data";
import { visibleActionsForGhost, type Ghost, type GhostAction } from "@/lib/ghost";
import { ghostLabel } from "@/lib/ghost-label";

export type InspectorSelection =
  | { type: "ghost"; id: string }
  | { type: "building"; id: string }
  | { type: "district"; id: string }
  | { type: "crew"; id: string };

export interface PreviewLogEntry {
  id: string;
  ghostId: string;
  action: string;
  source: string;
  reason?: string;
}

const actionLabels: Record<GhostAction, string> = {
  approve: "Approve",
  exorcise: "Exorcise",
  bury: "Bury",
  revive: "Revive",
};

interface GhostPanelProps {
  selection: InspectorSelection | null;
  ghosts: Ghost[];
  buildings: CityBuilding[];
  districts: DistrictDefinition[];
  crew: CrewMember[];
  history: PreviewLogEntry[];
  connection: GhostConnection;
  notice?: string;
  error?: string;
  actionProgress?: string;
  onAction: (ghost: Ghost, action: GhostAction, reason?: string) => Promise<string | undefined>;
  onClose: () => void;
}

function BuildingDetails({ building, ghosts }: { building: CityBuilding; ghosts: Ghost[] }) {
  const associated = ghosts.filter(
    (ghost) => ghost.building === building.path || ghost.building.startsWith(`${building.path}/`),
  );

  return <><dl className="details"><dt>Path</dt><dd className="citation">{building.path}</dd><dt>Kind</dt><dd>{building.kind}</dd><dt>Ghosts</dt><dd>{associated.length}</dd></dl><section className="recordList"><p className="eyebrow">Associated ghosts</p>{associated.length ? associated.map((ghost) => <article key={ghost.id} aria-label={`Ghost: ${ghostLabel(ghost)}`}><strong>{ghostLabel(ghost)}</strong><code>{ghost.source}</code><p>{ghost.status}</p></article>) : <p className="hint">No ghosts cite this building.</p>}</section></>;
}

function DistrictDetails({ district, buildings, ghosts }: { district: DistrictDefinition; buildings: CityBuilding[]; ghosts: Ghost[] }) {
  const contents = buildings.filter((building) => building.district === district.id);
  const ghostCount = ghosts.filter((ghost) => contents.some((building) => ghost.building === building.path || ghost.building.startsWith(`${building.path}/`))).length;
  return <><dl className="details"><dt>District</dt><dd>{district.name}</dd><dt>Buildings</dt><dd>{contents.length}</dd><dt>Ghosts</dt><dd>{ghostCount}</dd></dl><section className="recordList"><p className="eyebrow">Contents</p>{contents.length ? contents.map((building) => <article key={building.id}><strong>{building.label}</strong><code>{building.path}</code></article>) : <p className="hint">This is an empty lot.</p>}</section></>;
}

export default function GhostPanel({ selection, ghosts, buildings, districts, crew, history, connection, notice, error, actionProgress, onAction, onClose }: GhostPanelProps) {
  const [burying, setBurying] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const ghost = selection?.type === "ghost" ? ghosts.find((item) => item.id === selection.id) ?? null : null;
  const availableActions = ghost === null ? [] : visibleActionsForGhost(ghost);
  const building = selection?.type === "building" ? buildings.find((item) => item.id === selection.id) ?? null : null;
  const district = selection?.type === "district" ? districts.find((item) => item.id === selection.id) ?? null : null;
  const crewMember = selection?.type === "crew" ? crew.find((item) => item.id === selection.id) ?? null : null;

  useEffect(() => { setBurying(false); setReason(""); setMessage(""); }, [selection?.id, selection?.type]);

  const missingSelection = !selection || (selection.type === "ghost" && !ghost) || (selection.type === "building" && !building) || (selection.type === "district" && !district) || (selection.type === "crew" && !crewMember);
  if (missingSelection) return null;

  const actionMode = connection === "real" ? "Real MCP action" : "Local preview";
  const runAction = async (action: GhostAction, burialReason?: string) => {
    if (!ghost) return;
    if (action === "bury" && burialReason === undefined) { setBurying(true); setMessage(""); return; }
    const result = await onAction(ghost, action, burialReason);
    if (result) setMessage(result);
  };
  const confirmBury = async () => {
    const cleanReason = reason.trim();
    const validationError = burialReasonError(reason);
    if (validationError) { setMessage(validationError); return; }
    await runAction("bury", cleanReason);
    setBurying(false);
    setReason("");
  };

  const heading = ghost ? ghostLabel(ghost) : building ? building.label : district ? district.name : crewMember!.id;
  const eyebrow = ghost ? "Ghost inspector" : building ? "Building record" : district ? "District record" : "Crew record";

  return <aside className="inspector" aria-label={`${eyebrow}: ${heading}`}><header className="inspectorHeader"><div><p className="eyebrow">{eyebrow}</p><h2>{heading}</h2></div><button className="iconButton" type="button" onClick={onClose} aria-label="Close inspector">×</button></header><div className="inspectorBody">
    {ghost ? <><p className={`status status-${ghost.status}`}>{ghost.status}</p><dl className="details"><dt>ID</dt><dd className="citation">{ghost.id}</dd><dt>Source</dt><dd className="citation">{ghost.source}</dd><dt>Evidence</dt><dd>{ghost.evidence}</dd><dt>Surface</dt><dd>{ghost.surface}</dd><dt>Session</dt><dd>{ghost.session}</dd><dt>Building</dt><dd className="citation">{ghost.building}</dd>{ghost.reason ? <><dt>Burial reason</dt><dd>{ghost.reason}</dd></> : null}</dl><section className="previewActions"><div><p className="eyebrow">{actionMode}</p><p className="hint">{connection === "real" ? "Resolves through the shared MCP server." : "No MCP call. No persistent write."}</p></div>{notice ? <p className="availabilityNotice" role="status">{notice}</p> : null}{error ? <p className="actionError" role="alert">{error}</p> : null}<div className="actionRow">{availableActions.map((action) => <button key={action} type="button" className={`actionButton ${action}`} disabled={actionProgress === ghost.id} onClick={() => void runAction(action)} aria-label={`${actionLabels[action]} ${ghostLabel(ghost)}`}>{actionProgress === ghost.id ? "Resolving…" : actionLabels[action]}</button>)}</div>{burying ? <div className="buryForm"><label htmlFor="burial-reason">Why bury this ghost?</label><textarea id="burial-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="A non-empty reason is required." rows={3}/><div className="actionRow"><button type="button" className="actionButton bury" disabled={actionProgress === ghost.id} onClick={() => void confirmBury} aria-label={`${connection === "real" ? "Confirm burial" : "Confirm local burial"} ${ghostLabel(ghost)}`}>{connection === "real" ? "Confirm burial" : "Confirm local burial"}</button><button type="button" className="textButton" onClick={() => setBurying(false)}>Cancel</button></div></div> : null}{message ? <p className="previewMessage" role="status">{message}</p> : null}</section><section className="recordList"><p className="eyebrow">This ghost&apos;s preview history</p>{history.filter((entry) => entry.ghostId === ghost.id).map((entry) => <article key={entry.id}><strong>{entry.action}</strong><code>{entry.source}</code>{entry.reason ? <p>Reason: {entry.reason}</p> : null}</article>)}{!history.some((entry) => entry.ghostId === ghost.id) ? <p className="hint">No local preview actions yet.</p> : null}</section></> : null}
    {building ? <BuildingDetails building={building} ghosts={ghosts} /> : null}{district ? <DistrictDetails district={district} buildings={buildings} ghosts={ghosts} /> : null}{crewMember ? <dl className="details"><dt>Agent file</dt><dd className="citation">{crewMember.path}</dd><dt>Presence</dt><dd>Real agent definition discovered.</dd></dl> : null}
  </div></aside>;
}
