"use client";

import { useEffect, useState } from "react";
import type {
  CityBuilding,
  CityRelation,
  CitySearchEntry,
  CityTraceData,
  CrewMember,
  DistrictDefinition,
} from "@/lib/city";
import { relationOwnerId, visibleRelations } from "@/lib/city-relations";
import { burialReasonError, type GhostConnection } from "@/lib/ghost-data";
import { visibleActionsForGhost, type Ghost, type GhostAction } from "@/lib/ghost";
import { ghostLabel } from "@/lib/ghost-label";

export type InspectorSelection =
  | { type: "ghost"; id: string }
  | { type: "building"; id: string }
  | { type: "district"; id: string }
  | { type: "crew"; id: string }
  | { type: "task"; id: string; file: string };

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
  relations: CityRelation[];
  searchMatch: CitySearchEntry | null;
  trace: CityTraceData;
  history: PreviewLogEntry[];
  connection: GhostConnection;
  notice?: string;
  error?: string;
  actionProgress?: string;
  asOf?: string;
  onAction: (ghost: Ghost, action: GhostAction, reason?: string) => Promise<string | undefined>;
  onSelectRelation: (selection: InspectorSelection) => void;
  onClose: () => void;
}

function BuildingFacts({ building, ghosts }: { building: CityBuilding; ghosts: Ghost[] }) {
  const associated = ghosts.filter(
    (ghost) => ghost.building === building.path || ghost.building.startsWith(`${building.path}/`),
  );
  const spec = building.content?.type === "spec" ? building.content : null;

  return (
    <dl className="details">
      <dt>Path</dt><dd className="citation">{building.path}</dd>
      <dt>Kind</dt><dd>{building.kind}</dd>
      {spec ? <><dt>Tasks:</dt><dd>{spec.completedTaskCount} of {spec.taskCount} done</dd><dt>Task file</dt><dd className="citation">{spec.tasksPath}</dd></> : null}
      {building.lastTouched ? <><dt>Last touched</dt><dd>{building.lastTouched.date} ({building.lastTouched.daysAgo} days ago) in <code>{building.lastTouched.shortSha ?? "uncommitted"}</code></dd></> : null}
      <dt>Ghosts</dt><dd>{associated.length}</dd>
    </dl>
  );
}

function BuildingGhosts({ building, ghosts }: { building: CityBuilding; ghosts: Ghost[] }) {
  const associated = ghosts.filter(
    (ghost) => ghost.building === building.path || ghost.building.startsWith(`${building.path}/`),
  );

  return (
    <section className="recordList">
      <p className="eyebrow">Associated ghosts</p>
      {associated.length ? associated.map((ghost) => (
        <article key={ghost.id} aria-label={`Ghost: ${ghostLabel(ghost)}`}>
          <strong>{ghostLabel(ghost)}</strong>
          <code>{ghost.source}</code>
          <p>{ghost.status}</p>
        </article>
      )) : <p className="hint">No ghosts cite this building.</p>}
    </section>
  );
}

function DistrictDetails({ district, buildings, ghosts }: {
  district: DistrictDefinition;
  buildings: CityBuilding[];
  ghosts: Ghost[];
}) {
  const contents = buildings.filter((building) => building.district === district.id);
  const ghostCount = ghosts.filter((ghost) => contents.some(
    (building) => ghost.building === building.path || ghost.building.startsWith(`${building.path}/`),
  )).length;

  return (
    <>
      <dl className="details">
        <dt>District</dt><dd>{district.name}</dd>
        <dt>Buildings</dt><dd>{contents.length}</dd>
        <dt>Ghosts</dt><dd>{ghostCount}</dd>
      </dl>
      <section className="recordList">
        <p className="eyebrow">Contents</p>
        {contents.length ? contents.map((building) => (
          <article key={building.id}>
            <strong>{building.label}</strong>
            <code>{building.path}</code>
          </article>
        )) : <p className="hint">This is an empty lot.</p>}
      </section>
    </>
  );
}

function RelationDetails({
  selection,
  relations,
  crew,
  buildings,
  onSelect,
}: {
  selection: InspectorSelection;
  relations: CityRelation[];
  crew: CrewMember[];
  buildings: CityBuilding[];
  onSelect: (selection: InspectorSelection) => void;
}) {
  const owner = relationOwnerId(selection, crew);
  const entries = visibleRelations(selection, relations, crew).flatMap((relation) => {
    const otherId = relation.from === owner ? relation.to : relation.from;
    const building = buildings.find((item) => item.id === otherId);
    return building ? [{ relation, building }] : [];
  });

  return (
    <section className="recordList">
      <p className="eyebrow">Relations</p>
      {entries.length ? entries.map(({ relation, building }) => (
        <button
          className="relationRecord"
          type="button"
          key={`${relation.from}-${relation.to}-${relation.kind}`}
          onClick={() => onSelect({ type: "building", id: building.id })}
        >
          <strong>{relation.kind}</strong>
          <code>{building.path}</code>
        </button>
      )) : <p className="hint">No resolved building relations.</p>}
    </section>
  );
}

function SearchMatch({ match }: { match: CitySearchEntry }) {
  return (
    <section className="recordList">
      <p className="eyebrow">Found</p>
      <article>
        <code>{match.file}:{match.line}</code>
        <p>{match.text}</p>
      </article>
    </section>
  );
}

function TraceDetails({
  selection,
  building,
  searchMatch,
  trace,
  onSelect,
}: {
  selection: InspectorSelection | null;
  building: CityBuilding | null;
  searchMatch: CitySearchEntry | null;
  trace: CityTraceData;
  onSelect: (selection: InspectorSelection) => void;
}) {
  const task = selection?.type === "task"
    ? trace.tasks.find((item) => item.id === selection.id && item.file === selection.file)
    : undefined;
  const requirement = building && searchMatch?.buildingId === building.id && searchMatch.category === "requirement"
    ? trace.requirements.find((item) => item.file === searchMatch.file && item.line === searchMatch.line)
    : undefined;
  const codeFile = building?.kind === "code" ? building.path : undefined;
  const tasks = task ? [task] : requirement
    ? trace.tasks.filter((item) => item.file.replace(/\/tasks\.md$/, "/requirements.md") === requirement.file && item.requirements.includes(requirement.number))
    : codeFile ? trace.tasks.filter((item) => item.commit?.files.includes(codeFile)) : [];
  if (!tasks.length && !requirement && !codeFile) return null;

  const requirementRecords = requirement ? [requirement] : task
    ? trace.requirements.filter((item) => item.file === task.file.replace(/\/tasks\.md$/, "/requirements.md") && task.requirements.includes(item.number))
    : tasks.flatMap((item) => trace.requirements.filter((requirement) => (
      requirement.file === item.file.replace(/\/tasks\.md$/, "/requirements.md") && item.requirements.includes(requirement.number)
    )));
  const uniqueRequirements = [...new Map(requirementRecords.map((item) => [`${item.file}:${item.line}`, item])).values()];

  return (
    <section className="recordList">
      <p className="eyebrow">Trace</p>
      {uniqueRequirements.map((item) => {
        const linkedTask = tasks.find((task) => task.requirements.includes(item.number));
        return (
        <button className="relationRecord" type="button" key={`${item.file}:${item.line}`} onClick={() => linkedTask ? onSelect({ type: "task", id: linkedTask.id, file: linkedTask.file }) : onSelect({ type: "building", id: item.file.replace(/\/requirements\.md$/, "") })}>
          <strong>Requirement {item.number}</strong><code>{item.file}:{item.line}</code>
        </button>
        );
      })}
      {tasks.map((item) => (
        <article key={`${item.file}:${item.id}`}>
          <button className="relationRecord" type="button" onClick={() => onSelect({ type: "task", id: item.id, file: item.file })}>
            <strong>Task {item.id}</strong><code>{item.file}:{item.line}</code>
          </button>
          {item.commit ? <button className="relationRecord" type="button" onClick={() => onSelect({ type: "task", id: item.id, file: item.file })}>
            <strong>{item.commit.shortSha}</strong><span>{item.commit.subject}</span>
          </button> : <p className="hint">No ticking commit.</p>}
          {item.commit?.files.map((file) => (
            <button className="relationRecord" type="button" key={file} onClick={() => onSelect({ type: "building", id: file })}>
              <strong>File</strong><code>{file}</code>
            </button>
          ))}
        </article>
      ))}
      {!tasks.length ? <p className="hint">No traced task reaches this source file.</p> : null}
    </section>
  );
}

export default function GhostPanel({
  selection,
  ghosts,
  buildings,
  districts,
  crew,
  relations,
  searchMatch,
  trace,
  history,
  connection,
  notice,
  error,
  actionProgress,
  asOf,
  onAction,
  onSelectRelation,
  onClose,
}: GhostPanelProps) {
  const [burying, setBurying] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const ghost = selection?.type === "ghost" ? ghosts.find((item) => item.id === selection.id) ?? null : null;
  const availableActions = ghost === null ? [] : visibleActionsForGhost(ghost);
  const building = selection?.type === "building"
    ? buildings.find((item) => item.id === selection.id) ?? null
    : null;
  const district = selection?.type === "district"
    ? districts.find((item) => item.id === selection.id) ?? null
    : null;
  const crewMember = selection?.type === "crew"
    ? crew.find((item) => item.id === selection.id) ?? null
    : null;
  const selectedTask = selection?.type === "task"
    ? trace.tasks.find((item) => item.id === selection.id && item.file === selection.file) ?? null
    : null;

  useEffect(() => {
    setBurying(false);
    setReason("");
    setMessage("");
  }, [selection?.id, selection?.type]);

  const missingSelection = !selection
    || (selection.type === "ghost" && !ghost)
    || (selection.type === "building" && !building)
    || (selection.type === "district" && !district)
    || (selection.type === "crew" && !crewMember)
    || (selection.type === "task" && !selectedTask);
  if (missingSelection) return null;

  const actionMode = connection === "real" ? "Real MCP action" : "Local preview";
  const runAction = async (action: GhostAction, burialReason?: string) => {
    if (!ghost) return;
    if (action === "bury" && burialReason === undefined) {
      setBurying(true);
      setMessage("");
      return;
    }
    const result = await onAction(ghost, action, burialReason);
    if (result) setMessage(result);
  };
  const confirmBury = async () => {
    const cleanReason = reason.trim();
    const validationError = burialReasonError(reason);
    if (validationError) {
      setMessage(validationError);
      return;
    }
    await runAction("bury", cleanReason);
    setBurying(false);
    setReason("");
  };

  const heading = ghost ? ghostLabel(ghost) : building ? building.label : district ? district.name : selectedTask ? `Task ${selectedTask.id}` : crewMember!.id;
  const eyebrow = ghost ? "Ghost inspector" : building ? "Building record" : district ? "District record" : selectedTask ? "Task record" : "Crew record";
  const foundMatch = building && searchMatch?.buildingId === building.id ? searchMatch : null;
  const specContent = building?.content?.type === "spec" ? building.content : null;

  return (
    <aside className="inspector" aria-label={`${eyebrow}: ${heading}`}>
      <header className="inspectorHeader">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          {asOf ? <p className="asOf">As of {asOf}</p> : null}
          <h2>{heading}</h2>
        </div>
        <button className="iconButton" type="button" onClick={onClose} aria-label="Close inspector">×</button>
      </header>
      <div className="inspectorBody">
        {building ? <>
          {foundMatch ? <SearchMatch match={foundMatch} /> : null}
          <BuildingFacts building={building} ghosts={ghosts} />
          {specContent ? <section className="recordList">
            <p className="eyebrow">Tasks</p>
            {trace.tasks.filter((task) => task.file === specContent.tasksPath).map((task) => (
              <button className="relationRecord" type="button" key={`${task.file}:${task.id}`} onClick={() => onSelectRelation({ type: "task", id: task.id, file: task.file })}>
                <strong>Task {task.id}</strong><code>{task.file}:{task.line}</code>
              </button>
            ))}
          </section> : null}
          <TraceDetails selection={selection} building={building} searchMatch={searchMatch} trace={trace} onSelect={onSelectRelation} />
          <RelationDetails selection={selection} relations={relations} crew={crew} buildings={buildings} onSelect={onSelectRelation} />
          <BuildingGhosts building={building} ghosts={ghosts} />
        </> : null}
        {selectedTask ? <>
          <dl className="details">
            <dt>Source</dt><dd className="citation">{selectedTask.file}:{selectedTask.line}</dd>
            <dt>Status</dt><dd>{selectedTask.done ? "ticked" : "unticked"}</dd>
          </dl>
          <TraceDetails selection={selection} building={null} searchMatch={null} trace={trace} onSelect={onSelectRelation} />
        </> : null}
        {ghost ? <>
          <p className={`status status-${ghost.status}`}>{ghost.status}</p>
          {ghost.session === "demo-haunt" ? <p className="demoTag" role="note">Demo, saboteur</p> : null}
          <dl className="details">
            <dt>ID</dt><dd className="citation">{ghost.id}</dd>
            <dt>Source</dt><dd className="citation">{ghost.source}</dd>
            <dt>Evidence</dt><dd>{ghost.evidence}</dd>
            <dt>Surface</dt><dd>{ghost.surface}</dd>
            <dt>Session</dt><dd>{ghost.session}</dd>
            <dt>Building</dt><dd className="citation">{ghost.building}</dd>
            {ghost.reason ? <><dt>Burial reason</dt><dd>{ghost.reason}</dd></> : null}
          </dl>
          <section className="previewActions">
            <div>
              <p className="eyebrow">{actionMode}</p>
              <p className="hint">{connection === "real" ? "Resolves through the shared MCP server." : "No MCP call. No persistent write."}</p>
            </div>
            {notice ? <p className="availabilityNotice" role="status">{notice}</p> : null}
            {error ? <p className="actionError" role="alert">{error}</p> : null}
            <div className="actionRow">
              {availableActions.map((action) => (
                <button key={action} type="button" className={`actionButton ${action}`} disabled={actionProgress === ghost.id} onClick={() => void runAction(action)} aria-label={`${actionLabels[action]} ${ghostLabel(ghost)}`}>
                  {actionProgress === ghost.id ? "Resolving…" : actionLabels[action]}
                </button>
              ))}
            </div>
            {burying ? <div className="buryForm">
              <label htmlFor="burial-reason">Why bury this ghost?</label>
              <textarea id="burial-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="A non-empty reason is required." rows={3} />
              <div className="actionRow">
                <button type="button" className="actionButton bury" disabled={actionProgress === ghost.id} onClick={() => void confirmBury} aria-label={`${connection === "real" ? "Confirm burial" : "Confirm local burial"} ${ghostLabel(ghost)}`}>
                  {connection === "real" ? "Confirm burial" : "Confirm local burial"}
                </button>
                <button type="button" className="textButton" onClick={() => setBurying(false)}>Cancel</button>
              </div>
            </div> : null}
            {message ? <p className="previewMessage" role="status">{message}</p> : null}
          </section>
          <section className="recordList">
            <p className="eyebrow">This ghost&apos;s preview history</p>
            {history.filter((entry) => entry.ghostId === ghost.id).map((entry) => (
              <article key={entry.id}>
                <strong>{entry.action}</strong>
                <code>{entry.source}</code>
                {entry.reason ? <p>Reason: {entry.reason}</p> : null}
              </article>
            ))}
            {!history.some((entry) => entry.ghostId === ghost.id) ? <p className="hint">No local preview actions yet.</p> : null}
          </section>
          <RelationDetails selection={selection} relations={relations} crew={crew} buildings={buildings} onSelect={onSelectRelation} />
        </> : null}
        {district ? <>
          <DistrictDetails district={district} buildings={buildings} ghosts={ghosts} />
          <RelationDetails selection={selection} relations={relations} crew={crew} buildings={buildings} onSelect={onSelectRelation} />
        </> : null}
        {crewMember ? <>
          <dl className="details">
            <dt>Agent file</dt><dd className="citation">{crewMember.path}</dd>
            <dt>Presence</dt><dd>Real agent definition discovered.</dd>
          </dl>
          <RelationDetails selection={selection} relations={relations} crew={crew} buildings={buildings} onSelect={onSelectRelation} />
        </> : null}
      </div>
    </aside>
  );
}
