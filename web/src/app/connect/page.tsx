import CopyButton from "@/components/CopyButton";
import { loadConnectData } from "@/lib/connect-data";

export const dynamic = "force-dynamic";

function CopyableBlock({ label, text }: { label: string; text: string }) {
  return (
    <section className="connectCodeBlock" aria-label={label}>
      <div className="connectCodeHeader">
        <span>{label}</span>
        <CopyButton text={text} label={label} />
      </div>
      <pre><code>{text}</code></pre>
    </section>
  );
}

export default async function ConnectPage() {
  const connection = await loadConnectData();

  return (
    <main className="connectPage">
      <a className="backToCity" href="/">← Back to the city</a>
      <article className="connectCard">
        <header className="connectHeader">
          <p className="eyebrow">Open the Gate</p>
          <h1>Connect your Kiro agent</h1>
          <p>These instructions use the server scripts and Kiro files in this office.</p>
        </header>
        <ol className="connectSteps">
          <li>
            <h2>Run the shared MCP server</h2>
            <p>Set the environment names read by the MCP server source, then build and start the server.</p>
            <CopyableBlock label="Start the MCP server" text={connection.serverCommand} />
          </li>
          <li>
            <h2>Set your agent environment</h2>
            <p>Set the environment names declared by this office&apos;s MCP configuration.</p>
            <p className="hint">Optional owner alerts use <code>HAUNTED_OFFICE_NOTIFY=macos</code>, <code>HAUNTED_OFFICE_NOTIFY_WEBHOOK</code>, <code>HAUNTED_OFFICE_NOTIFY_FORMAT</code>, and <code>HAUNTED_OFFICE_CITY_URL</code>. When a Kiro hook payload has no surface, set its own <code>HAUNTED_OFFICE_SURFACE=cli</code> or <code>ide</code>.</p>
            <CopyableBlock
              label="Agent environment"
              text={connection.agentEnvironmentCommand}
            />
          </li>
          <li>
            <h2>Copy the Kiro configuration</h2>
            <p>Copy these repository files into the agent workspace after replacing only the shown placeholders.</p>
            <CopyableBlock label=".kiro/settings/mcp.json" text={connection.mcpConfig} />
            <CopyableBlock label=".kiro/hooks/decision-guard.json" text={connection.guardConfig} />
          </li>
          <li>
            <h2>Optionally ask the Keeper</h2>
            <p>Run <code>kiro-cli chat --agent keeper</code> to use the read-only Crew agent that explains source-cited Ghosts.</p>
          </li>
          <li>
            <h2>Watch the city react</h2>
            <p>Try a tool action that matches a recorded decision. The guard blocks it, and the shared office can show the resulting Ghost.</p>
          </li>
        </ol>
        {connection.publicDocsUrl ? (
          <p className="connectDocs"><a href={connection.publicDocsUrl}>Read this office&apos;s README</a></p>
        ) : null}
      </article>
    </main>
  );
}
