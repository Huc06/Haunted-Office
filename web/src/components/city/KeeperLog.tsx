import type { Ghost, GhostAction } from "@/lib/ghost";
import { ghostLabel } from "@/lib/ghost-label";
import type { PreviewLogEntry } from "../GhostPanel";

interface KeeperLogProps {
  buriedGhosts: Ghost[];
  departedGhosts: Ghost[];
  history: PreviewLogEntry[];
  onClose: () => void;
  onRevive: (ghost: Ghost, action: GhostAction) => void;
}

export function KeeperLog({
  buriedGhosts,
  departedGhosts,
  history,
  onClose,
  onRevive,
}: KeeperLogProps) {
  const isEmpty = !buriedGhosts.length && !departedGhosts.length && !history.length;

  return (
    <section className="ledger" role="dialog" aria-modal="true" aria-label="Keeper's log">
      <header className="inspectorHeader">
        <div>
          <p className="eyebrow">Keeper&apos;s log</p>
          <h2>Ghost records</h2>
        </div>
        <button className="iconButton" type="button" onClick={onClose} aria-label="Close Keeper's log">
          ×
        </button>
      </header>
      <div className="ledgerBody">
        {buriedGhosts.length ? (
          <>
            <p className="eyebrow">Resting in the Graveyard</p>
            {buriedGhosts.map((ghost) => (
              <article key={ghost.id} aria-label={`Ghost: ${ghostLabel(ghost)}`}>
                <strong>{ghostLabel(ghost)}</strong>
                <code>{ghost.source}</code>
                <p>Burial reason: {ghost.reason}</p>
                <div className="actionRow">
                  <button
                    type="button"
                    className="actionButton revive"
                    aria-label={`Revive ${ghostLabel(ghost)} locally`}
                    onClick={() => onRevive(ghost, "revive")}
                  >
                    Revive locally
                  </button>
                </div>
              </article>
            ))}
          </>
        ) : null}
        {departedGhosts.length ? (
          <>
            <p className="eyebrow">Departed from the city</p>
            {departedGhosts.map((ghost) => (
              <article key={ghost.id} aria-label={`Ghost: ${ghostLabel(ghost)}`}>
                <strong>
                  {ghostLabel(ghost)} · {ghost.status}
                </strong>
                <code>{ghost.source}</code>
                <p>{ghost.evidence}</p>
              </article>
            ))}
          </>
        ) : null}
        {history.length ? (
          <>
            <p className="eyebrow">This tab&apos;s preview actions</p>
            {history.map((entry) => (
              <article key={entry.id}>
                <strong>{entry.action}</strong>
                <code>{entry.source}</code>
                {entry.reason ? <p>Reason: {entry.reason}</p> : null}
              </article>
            ))}
          </>
        ) : null}
        {isEmpty ? <p>No local preview decisions yet.</p> : null}
      </div>
    </section>
  );
}
