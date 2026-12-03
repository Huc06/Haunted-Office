import type { CityTimeline } from "@/lib/city-timeline";

export function TimeMachine({
  timeline,
  value,
  reducedMotion,
  onChange,
  onPlay,
}: {
  timeline: CityTimeline;
  value: number;
  reducedMotion: boolean;
  onChange: (value: number) => void;
  onPlay: () => void;
}) {
  const commits = timeline.commits;
  const atNow = value >= commits.length;
  const commit = atNow ? undefined : commits[value];
  const markerId = "timeline-markers";

  return (
    <section className="timeMachine" aria-label="Time machine">
      <div className="timeMachineHeader">
        <div>
          <p className="eyebrow">Time machine</p>
          <strong>{atNow ? "Now" : `${formatDate(commit!.date)} · ${commit!.shortSha}`}</strong>
          {!atNow ? <span>{commit!.subject}</span> : <span>Live .kiro city data</span>}
        </div>
        <button type="button" onClick={onPlay} disabled={reducedMotion || commits.length === 0} aria-label="Play timeline">
          Play
        </button>
      </div>
      <div className="timelineSliderRow">
        <span aria-hidden="true">Past</span>
        <input
          aria-label="Select .kiro history commit, with Now at the right end"
          type="range"
          min={0}
          max={commits.length}
          value={value}
          step={1}
          list={markerId}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
        <span>Now</span>
      </div>
      <datalist id={markerId}>
        {commits.map((item, index) => <option key={item.sha} value={index} label={`${formatDate(item.date)} ${item.shortSha}`} />)}
      </datalist>
    </section>
  );
}

export function formatDate(date: string) {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
