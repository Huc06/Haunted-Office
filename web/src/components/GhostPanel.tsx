import type { Ghost } from "@/lib/ghost";

export default function GhostPanel({ ghost }: { ghost: Ghost | null }) {
  return (
    <aside style={{ width: 360, padding: 16, background: "#241636", overflow: "auto" }}>
      <h2 style={{ marginTop: 0 }}>Haunted Office</h2>
      {!ghost ? (
        <p>Click a ghost to see where it came from.</p>
      ) : (
        <dl>
          <dt>Ghost</dt>
          <dd>
            {ghost.id} ({ghost.type})
          </dd>
          <dt>Status</dt>
          <dd>{ghost.status}</dd>
          <dt>Source</dt>
          <dd>{ghost.source}</dd>
          <dt>Building</dt>
          <dd>{ghost.building}</dd>
          <dt>Evidence</dt>
          <dd>{ghost.evidence}</dd>
          <dt>Surface</dt>
          <dd>{ghost.surface}</dd>
          <dt>Session</dt>
          <dd>{ghost.session}</dd>
          {ghost.reason ? (
            <>
              <dt>Reason</dt>
              <dd>{ghost.reason}</dd>
            </>
          ) : null}
        </dl>
      )}
    </aside>
  );
}
