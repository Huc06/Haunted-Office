"use client";

import { useMemo, useState, type ReactNode, type RefObject } from "react";
import type { CitySearchEntry } from "@/lib/city";
import { searchCity, type CitySearchResult } from "@/lib/city-search";

function Highlight({ text, query }: { text: string; query: string }) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return text;
  const lower = text.toLocaleLowerCase();
  const pieces: ReactNode[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const matches = terms
      .map((term) => ({ index: lower.indexOf(term, cursor), length: term.length }))
      .filter((match) => match.index >= 0)
      .sort((a, b) => a.index - b.index || b.length - a.length);
    const next = matches[0];
    if (!next) {
      pieces.push(text.slice(cursor));
      break;
    }
    if (next.index > cursor) pieces.push(text.slice(cursor, next.index));
    pieces.push(<mark key={`${next.index}-${next.length}`}>{text.slice(next.index, next.index + next.length)}</mark>);
    cursor = next.index + next.length;
  }
  return <>{pieces}</>;
}

export function CitySearch({
  entries,
  inputRef,
  query,
  onQueryChange,
  onChoose,
}: {
  entries: CitySearchEntry[];
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (query: string) => void;
  onChoose: (result: CitySearchResult) => void;
}) {
  const results = useMemo(() => searchCity(entries, query), [entries, query]);
  const [activeIndex, setActiveIndex] = useState(0);
  const open = query.trim().length > 0;
  const activeResult = results[activeIndex];

  const updateQuery = (value: string) => {
    setActiveIndex(0);
    onQueryChange(value);
  };
  const choose = (result: CitySearchResult | undefined) => {
    if (!result) return;
    onChoose(result);
  };

  return (
    <div className="citySearch">
      <label className="srOnly" htmlFor="city-search">Find in the city</label>
      <input
        ref={inputRef}
        id="city-search"
        className="citySearchInput"
        type="search"
        autoComplete="off"
        placeholder="Find in the city"
        value={query}
        role="combobox"
        aria-autocomplete="list"
        aria-controls="city-search-results"
        aria-expanded={open}
        aria-activedescendant={activeResult ? `city-search-result-${activeIndex}` : undefined}
        onChange={(event) => updateQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => Math.min(Math.max(0, results.length - 1), index + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => Math.max(0, index - 1));
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(activeResult);
          } else if (event.key === "Escape") {
            event.preventDefault();
            updateQuery("");
          }
        }}
      />
      {open ? <div className="citySearchResults" id="city-search-results" role="listbox" aria-label="City search results">
        {results.length ? results.map((result, index) => (
          <button
            key={result.resultKey}
            id={`city-search-result-${index}`}
            className={`citySearchResult${index === activeIndex ? " isActive" : ""}`}
            type="button"
            role="option"
            aria-selected={index === activeIndex}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(result)}
          >
            <strong>
              {result.label}
              {result.hasGhost ? <small className="citySearchGhostTag">ghost</small> : null}
            </strong>
            <span><Highlight text={result.text} query={query} /></span>
            <code>{result.file}:{result.line}</code>
          </button>
        )) : <p className="citySearchEmpty" role="status">No city facts match “{query}”.</p>}
      </div> : null}
    </div>
  );
}
