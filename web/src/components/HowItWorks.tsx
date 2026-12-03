"use client";

import { useEffect, useState } from "react";
import {
  initialHowItWorksOpen,
  isWideHowItWorksViewport,
  shouldFoldHowItWorks,
} from "@/lib/how-it-works";

interface HowItWorksProps {
  inspectorOpen: boolean;
  dockCollapsed: boolean;
  dockClearance: number;
  documentationUrl?: string;
  onWideOpenChange?: (open: boolean) => void;
}

export default function HowItWorks({
  inspectorOpen,
  dockCollapsed,
  dockClearance,
  documentationUrl,
  onWideOpenChange,
}: HowItWorksProps) {
  // The server and the first client render deliberately use the wide-card markup.
  // CSS presents its pill form at narrow widths until the mounted effect can measure.
  const [viewportWidth, setViewportWidth] = useState<number | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [open, setOpen] = useState(initialHowItWorksOpen);

  useEffect(() => {
    const updateViewport = () => {
      setViewportWidth(window.innerWidth);
      setViewportHeight(window.innerHeight);
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  const mustFold = viewportWidth !== null && viewportHeight !== null && shouldFoldHowItWorks({
    inspectorOpen,
    dockCollapsed,
    viewportWidth,
    viewportHeight,
  });
  const cardOpen = open && !mustFold;
  const initialViewport = viewportWidth === null;
  const wideCardOpen = viewportWidth !== null
    && isWideHowItWorksViewport(viewportWidth)
    && cardOpen;

  useEffect(() => {
    onWideOpenChange?.(wideCardOpen);
    return () => onWideOpenChange?.(false);
  }, [onWideOpenChange, wideCardOpen]);

  return (
    <aside
      className={`howItWorks ${cardOpen ? "isOpen" : "isFolded"}${initialViewport ? " isInitial" : ""}`}
      style={{ bottom: dockClearance }}
      aria-label="How Haunted Office works"
    >
      <div className="howItWorksCard">
        <header className="howItWorksHeader">
          <div>
            <p className="eyebrow">New to the office?</p>
            <h2>How Haunted Office works</h2>
          </div>
          <button
            type="button"
            className="howItWorksHide"
            aria-expanded={cardOpen}
            onClick={() => setOpen(false)}
          >
            Hide
          </button>
        </header>
        <ol className="howItWorksSteps">
          <li>
            <strong>Your <code>.kiro/</code> becomes a city.</strong>
            <span>The server-side city reader makes a building for every real spec, steering file, agent, hook, skill, MCP server, and workflow it finds.</span>
          </li>
          <li>
            <strong>Problems become sourced Ghosts.</strong>
            <span>The decision guard blocks matching tool actions, stale unticked spec tasks past the threshold become Ghosts with <code>file:line</code> sources, and the decision-drift scanner checks tracked code.</span>
          </li>
          <li>
            <strong>You decide what happens next.</strong>
            <span>Owners approve, exorcise, or bury Ghosts with a reason through the shared MCP server. Crew agent profiles cannot resolve Ghosts.</span>
          </li>
        </ol>
        <section className="howItWorksLegend" aria-labelledby="city-legend-heading">
          <h3 id="city-legend-heading">On this screen</h3>
          <ul>
            <li><i className="legendMark ghostMark" />A Ghost floats over its building.</li>
            <li><i className="legendMark badgeMark" />The <b>N Ghosts</b> badge groups a crowded spot.</li>
            <li><i className="legendMark gateMark" />The Gate holds a Ghost without a discovered building.</li>
            <li><i className="legendMark lampMark" />Graveyard lamps mark buried Ghosts.</li>
            <li><i className="legendMark crewMark" />Crew figures wait in the Plaza when their agent files exist.</li>
          </ul>
        </section>
        <nav className="howItWorksLinks" aria-label="Haunted Office introduction links">
          <a className="connectLink" href="/connect">Connect your Kiro agent</a>
          {documentationUrl ? <a href={documentationUrl}>Read the README</a> : null}
        </nav>
      </div>
      <button
        type="button"
        className="howItWorksPill"
        aria-expanded={initialViewport ? false : cardOpen}
        disabled={mustFold}
        onClick={() => setOpen(true)}
      >
        How Haunted Office works
      </button>
    </aside>
  );
}
