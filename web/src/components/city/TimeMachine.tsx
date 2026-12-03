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
  const currentLabel = atNow
    ? "Now · live .kiro city"
    : `${formatDate(commit!.date)} · ${commit!.shortSha}`;

  return (
    <section className="timeMachine" aria-label="Time machine">
      <span className="timeMachineName">Time</span>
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
      <button type="button" onClick={onPlay} disabled={reducedMotion || commits.length === 0} aria-label="Play timeline">
        Play
      </button>
      <strong className="timeMachineCurrent" title={atNow ? "Live .kiro city data" : commit!.subject}>{currentLabel}</strong>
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
