"use client";

import { useState } from "react";
import type { Ghost, GhostAction } from "@/lib/ghost";

const actionLabels: Record<GhostAction, string> = {
  approve: "Approve",
  exorcise: "Exorcise",
  bury: "Bury",
  revive: "Revive",
};

interface GhostPanelProps {
  ghost: Ghost | null;
  onAction: (ghost: Ghost, action: GhostAction, reason?: string) => void;
  onClose: () => void;
}

export default function GhostPanel({ ghost, onAction, onClose }: GhostPanelProps) {
  const [burying, setBurying] = useState(false);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");

  if (!ghost) return null;

  const runAction = (action: GhostAction) => {
    if (action === "bury") {
      setBurying(true);
      setMessage("");
      return;
    }
    onAction(ghost, action);
    setMessage(`${actionLabels[action]} previewed locally. It will disappear on reload.`);
  };

  const confirmBury = () => {
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setMessage("A burial reason is required for local preview.");
      return;
    }
    onAction(ghost, "bury", cleanReason);
    setBurying(false);
    setReason("");
    setMessage("Burial previewed locally. Nothing was saved.");
  };

  return (
    <aside className="inspector" aria-label="Ghost inspector">
      <header className="inspectorHeader">
        <div>
          <p className="eyebrow">Ghost inspector</p>
          <h2>{ghost.id}</h2>
        </div>
        <button className="iconButton" type="button" onClick={onClose} aria-label="Close inspector">×</button>
      </header>
      <div className="inspectorBody">
        <p className={`status status-${ghost.status}`}>{ghost.status}</p>
        <dl className="details">
          <dt>Source</dt><dd className="citation">{ghost.source}</dd>
          <dt>Evidence</dt><dd>{ghost.evidence}</dd>
          <dt>Surface</dt><dd>{ghost.surface}</dd>
          <dt>Session</dt><dd>{ghost.session}</dd>
          <dt>Building</dt><dd className="citation">{ghost.building}</dd>
          {ghost.reason ? <><dt>Burial reason</dt><dd>{ghost.reason}</dd></> : null}
        </dl>

        <section className="previewActions">
          <div>
            <p className="eyebrow">Local preview</p>
            <p className="hint">No MCP call. No persistent write.</p>
          </div>
          <div className="actionRow">
            {ghost.actions.map((action) => (
              <button key={action} type="button" className={`actionButton ${action}`} onClick={() => runAction(action)}>
                {actionLabels[action]}
              </button>
            ))}
          </div>
          {burying ? (
            <div className="buryForm">
              <label htmlFor="burial-reason">Why bury this ghost?</label>
              <textarea id="burial-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="A non-empty reason is required." rows={3} />
              <div className="actionRow">
                <button type="button" className="actionButton bury" onClick={confirmBury}>Confirm local burial</button>
                <button type="button" className="textButton" onClick={() => setBurying(false)}>Cancel</button>
              </div>
            </div>
          ) : null}
          {message ? <p className="previewMessage" role="status">{message}</p> : null}
        </section>
      </div>
    </aside>
  );
}
