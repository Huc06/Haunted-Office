"use client";

import { useState } from "react";
import { burialReasonError } from "@/lib/ghost-data";
import { type Ghost, type GhostAction } from "@/lib/ghost";
import { ghostLabel } from "@/lib/ghost-label";

interface DecisionInboxProps {
  ghosts: Ghost[];
  actionProgress?: string;
  onAction: (ghost: Ghost, action: GhostAction, reason?: string) => Promise<string | undefined>;
  onReview: (ghost: Ghost) => void;
  onClose: () => void;
}

function recordedTime(ghost: Ghost): string {
  const createdAt = (ghost as Ghost & { createdAt?: unknown }).createdAt;
  if (typeof createdAt !== "string" || createdAt.trim().length === 0) return "Time not recorded";
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? createdAt : date.toLocaleString();
}

function InboxRecord({ ghost, actionProgress, onAction, onReview }: Omit<DecisionInboxProps, "ghosts" | "onClose"> & { ghost: Ghost }) {
  const [burying, setBurying] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const busy = actionProgress === ghost.id;

  const run = async (action: "approve" | "exorcise" | "bury", burialReason?: string) => {
    const result = await onAction(ghost, action, burialReason);
    if (result) setMessage(result);
  };

  const confirmBury = async () => {
    const error = burialReasonError(reason);
    if (error) {
      setMessage(error);
      return;
    }
    await run("bury", reason.trim());
    setBurying(false);
    setReason("");
  };

  return (
    <article className="inboxRecord">
      <div className="inboxRecordHeading">
        <strong>{ghostLabel(ghost)}</strong>
        <button type="button" className="textButton" onClick={() => onReview(ghost)}>Review</button>
      </div>
      <dl className="inboxFacts">
        <dt>Reason</dt><dd>{ghost.reason || "No reason recorded."}</dd>
        <dt>Surface</dt><dd>{ghost.surface}</dd>
        <dt>Time</dt><dd>{recordedTime(ghost)}</dd>
      </dl>
      <div className="actionRow">
        <button type="button" className="actionButton approve" disabled={busy} onClick={() => void run("approve")}>Approve</button>
        <button type="button" className="actionButton exorcise" disabled={busy} onClick={() => void run("exorcise")}>Exorcise</button>
        <button type="button" className="actionButton bury" disabled={busy} onClick={() => { setBurying(true); setMessage(""); }}>Bury</button>
      </div>
      {burying ? (
        <div className="buryForm">
          <label htmlFor={`inbox-burial-reason-${ghost.id}`}>Why bury this ghost?</label>
          <textarea id={`inbox-burial-reason-${ghost.id}`} value={reason} onChange={(event) => setReason(event.target.value)} rows={2} />
          <div className="actionRow">
            <button type="button" className="actionButton bury" disabled={busy} onClick={() => void confirmBury()}>Confirm burial</button>
            <button type="button" className="textButton" onClick={() => setBurying(false)}>Cancel</button>
          </div>
        </div>
      ) : null}
      {message ? <p className="previewMessage" role="status">{message}</p> : null}
    </article>
  );
}

export function DecisionInbox({ ghosts, actionProgress, onAction, onReview, onClose }: DecisionInboxProps) {
  return (
    <aside className="decisionInbox" aria-label="Needs your decision">
      <header className="inspectorHeader">
        <div>
          <p className="eyebrow">Shared Ghost records</p>
          <h2>Needs your decision</h2>
        </div>
        <button className="iconButton" type="button" onClick={onClose} aria-label="Close decision inbox">×</button>
      </header>
      <div className="decisionInboxBody">
        {ghosts.length ? ghosts.map((ghost) => (
          <InboxRecord
            key={ghost.id}
            ghost={ghost}
            actionProgress={actionProgress}
            onAction={onAction}
            onReview={onReview}
          />
        )) : <p className="hint">No open decision ghosts.</p>}
      </div>
    </aside>
  );
}
