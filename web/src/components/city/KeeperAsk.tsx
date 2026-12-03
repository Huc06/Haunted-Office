"use client";

import { useMemo, useState } from "react";
import type { CitySearchEntry } from "@/lib/city";
import { searchCity, type CitySearchResult } from "@/lib/city-search";

export function KeeperAsk({
  entries,
  onClose,
  onTour,
}: {
  entries: CitySearchEntry[];
  onClose: () => void;
  onTour: (results: CitySearchResult[]) => void;
}) {
  const [question, setQuestion] = useState("");
  const results = useMemo(() => searchCity(entries, question), [entries, question]);

  return (
    <aside className="keeperAsk" aria-label="Ask the Keeper">
      <header className="keeperAskHeader">
        <div><p className="eyebrow">Source context</p><h2>Ask the Keeper</h2></div>
        <button className="iconButton" type="button" onClick={onClose} aria-label="Close Ask the Keeper">×</button>
      </header>
      <div className="keeperAskBody">
        <label htmlFor="keeper-question">Question</label>
        <textarea id="keeper-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a source fact" rows={3} />
        {question.trim() ? <section className="recordList">
          <p className="eyebrow">Cited lines only</p>
          {results.length ? <>
            {results.map((result) => <article key={result.resultKey}><code>{result.file}:{result.line}</code><p>{result.text}</p></article>)}
            <button className="toolbarButton keeperTourButton" type="button" onClick={() => onTour(results)}>Tour</button>
          </> : <p className="hint">No cited source line matches “{question}”.</p>}
        </section> : <p className="hint">The Keeper searches source citations. It does not generate an answer.</p>}
      </div>
    </aside>
  );
}
