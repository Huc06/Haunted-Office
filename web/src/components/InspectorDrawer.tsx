import { Archive, Check, Copy, Flame, RotateCcw, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Ghost, GhostAction, SourceLine } from "@/lib/ghost";
import { CREW_MEMBERS, DISTRICTS, findHost, type GhostAnchor } from "@/city/layout";
import type { CityBuilding, CitySelection, CrewId, DistrictId } from "@/city/types";
import { STATUS_LABEL, SURFACE_LABEL, TYPE_COLOR, TYPE_LABEL } from "./labels";

interface InspectorDrawerProps {
  selection: CitySelection;
  buildings: CityBuilding[];
  ghosts: Ghost[];
  anchors: Map<string, GhostAnchor>;
  sources: Record<string, SourceLine>;
  onClose: () => void;
  onSelect: (sel: CitySelection) => void;
  onAction: (ghostId: string, action: GhostAction, reason?: string) => void;
}

const DIVIDER = "pt-3.5 border-t-2 border-[#3c2710]/15";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={`${DIVIDER} space-y-2`}>
      <div className="text-xs font-bold text-[#4a3219]">{title}</div>
      {children}
    </div>
  );
}

function CodeBox({ head, headColor, children }: { head: string; headColor: string; children?: ReactNode }) {
  return (
    <div className="p-3 rounded-xl bg-[#493214] border-2 border-[#140c04] text-[#fff9ed]">
      <div className={`font-mono-code text-xs break-all ${headColor}`}>{head}</div>
      {children && (
        <pre className="mt-1.5 font-mono-code text-xs text-[#fff9ed] whitespace-pre-wrap break-words">{children}</pre>
      )}
    </div>
  );
}

function GhostActions({
  ghost,
  onAction,
}: {
  ghost: Ghost;
  onAction: (id: string, action: GhostAction, reason?: string) => void;
}) {
  const [burying, setBurying] = useState(false);
  const [reason, setReason] = useState("");
  const can = (a: GhostAction) => ghost.actions.includes(a);

  if (burying) {
    // A buried ghost must keep its reason (design.md ghost schema).
    return (
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim()) return;
          onAction(ghost.id, "bury", reason.trim());
          setBurying(false);
          setReason("");
        }}
      >
        <label className="block text-xs font-bold text-[#4a3219]" htmlFor={`reason-${ghost.id}`}>
          Why bury it? The reason stays on the grave.
        </label>
        <input
          id={`reason-${ghost.id}`}
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Superseded by a newer decision"
          className="w-full px-3 py-1.5 rounded-lg border-2 border-[#140c04] bg-white text-sm text-[#261708] outline-none focus:ring-2 focus:ring-[#ffdf24]"
        />
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!reason.trim()}
            className="arcade-btn-stone inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Bury</span>
          </button>
          <button
            type="button"
            onClick={() => setBurying(false)}
            className="px-3 py-1.5 text-xs font-bold text-[#6b4d2b] hover:text-[#261708] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {can("approve") && (
        <button
          type="button"
          onClick={() => onAction(ghost.id, "approve")}
          className="arcade-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold arcade-stroke-sm whitespace-nowrap cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Approve</span>
        </button>
      )}
      {can("exorcise") && (
        <button
          type="button"
          onClick={() => onAction(ghost.id, "exorcise")}
          className="arcade-btn-green inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold arcade-stroke-sm whitespace-nowrap cursor-pointer"
        >
          <Flame className="w-3.5 h-3.5" />
          <span>Exorcise</span>
        </button>
      )}
      {can("bury") && (
        <button
          type="button"
          onClick={() => setBurying(true)}
          className="arcade-btn-stone inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer"
        >
          <Archive className="w-3.5 h-3.5" />
          <span>Bury</span>
        </button>
      )}
      {can("revive") && (
        <button
          type="button"
          onClick={() => onAction(ghost.id, "revive")}
          className="arcade-btn-sky inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-extrabold arcade-stroke-sm whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Revive</span>
        </button>
      )}
    </div>
  );
}

function GhostCard({
  ghost,
  onSelect,
  onAction,
}: {
  ghost: Ghost;
  onSelect: (sel: CitySelection) => void;
  onAction: InspectorDrawerProps["onAction"];
}) {
  return (
    <div className="p-3 rounded-xl toy-subcard space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#6b4d2b]">
        <span className={TYPE_COLOR[ghost.type]}>{TYPE_LABEL[ghost.type]}</span>
        <span>{STATUS_LABEL[ghost.status]}</span>
      </div>
      <button
        type="button"
        onClick={() => onSelect({ type: "ghost", id: ghost.id })}
        className="text-left text-sm font-extrabold text-[#261708] hover:text-[#b45309] transition-colors cursor-pointer"
      >
        {ghost.evidence}
      </button>
      <div className="font-mono-code text-[11px] font-semibold text-[#8c4a00] break-all">{ghost.source}</div>
      {ghost.reason && <div className="text-[11px] text-[#593c1e]">Reason: {ghost.reason}</div>}
      <div className="pt-1">
        <GhostActions ghost={ghost} onAction={onAction} />
      </div>
    </div>
  );
}

export function InspectorDrawer({
  selection,
  buildings,
  ghosts,
  anchors,
  sources,
  onClose,
  onSelect,
  onAction,
}: InspectorDrawerProps) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!selection) return null;

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(text);
    window.setTimeout(() => setCopied(null), 1500);
  };

  const ghostDetail = (g: Ghost) => {
    const host = findHost(g, buildings);
    const place = anchors.get(g.id)?.place;
    const line = sources[g.id]?.text ?? null;
    return (
      <div className="space-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6b4d2b] font-semibold mb-1">
            <span className={`font-extrabold ${TYPE_COLOR[g.type]}`}>{TYPE_LABEL[g.type]}</span>
            <span aria-hidden="true">·</span>
            <span>{STATUS_LABEL[g.status]}</span>
          </div>
          <h2 className="font-display text-lg font-extrabold text-[#261708] leading-snug">Ghost {g.id}</h2>
        </div>

        <Section title="Source (file:line)">
          <div className="flex justify-end -mt-6">
            <button
              type="button"
              onClick={() => copy(g.source)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#b45309] hover:text-[#78350f] cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{copied === g.source ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <CodeBox head={g.source} headColor="text-[#ffdf24]">
            {line ?? "This file or line does not exist in the repo yet."}
          </CodeBox>
        </Section>

        <Section title="Evidence">
          <CodeBox head={g.type === "decision" ? "blocked tool_input" : "stale line"} headColor="text-[#ffa3bd]">
            {g.evidence}
          </CodeBox>
        </Section>

        <Section title="Where it came from">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="font-bold text-[#6b4d2b]">Surface</dt>
            <dd className="text-[#261708]">{SURFACE_LABEL[g.surface]}</dd>
            <dt className="font-bold text-[#6b4d2b]">Session</dt>
            <dd className="font-mono-code text-[#261708] break-all">{g.session}</dd>
            <dt className="font-bold text-[#6b4d2b]">Building</dt>
            <dd className="font-mono-code text-[#261708] break-all">{g.building}</dd>
            {g.reason && (
              <>
                <dt className="font-bold text-[#6b4d2b]">Reason</dt>
                <dd className="text-[#261708]">{g.reason}</dd>
              </>
            )}
          </dl>
          {host ? (
            <button
              type="button"
              onClick={() => onSelect({ type: "building", id: host.id })}
              className="text-xs font-bold text-[#0369a1] hover:text-[#075985] underline underline-offset-4 cursor-pointer"
            >
              Go to {host.item.name} ({DISTRICTS[host.district].name})
            </button>
          ) : (
            <p className="text-xs text-[#9a4b00] font-semibold">
              No building holds {g.building} yet, so this ghost waits at the Gate.
            </p>
          )}
        </Section>

        <Section title="Decide">
          <GhostActions ghost={g} onAction={onAction} />
          {place === "gone" && (
            <p className="text-xs text-[#6b4d2b]">It has left the city. The Keeper&apos;s log still lists it.</p>
          )}
        </Section>
      </div>
    );
  };

  const buildingDetail = (id: string) => {
    const b = buildings.find((x) => x.id === id);
    if (!b) return null;
    const d = DISTRICTS[b.district];
    const here = ghosts.filter((g) => findHost(g, buildings)?.id === b.id);
    return (
      <div className="space-y-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#6b4d2b] mb-1">
            <span style={{ color: d.accentHex }}>{d.name}</span>
            <span aria-hidden="true">·</span>
            <span>{d.unitRule}</span>
          </div>
          <h2 className="font-display text-lg font-extrabold text-[#261708]">{b.item.name}</h2>
          <div className="font-mono-code text-xs font-semibold text-[#9a4b00] mt-1 break-all">{b.item.path}</div>
          {b.item.files && b.item.files.length > 0 && (
            <div className="mt-1.5 text-xs text-[#4a3219]">Files: {b.item.files.join(", ")}</div>
          )}
        </div>

        <Section title={b.item.excerptFile ? `First lines of ${b.item.excerptFile}` : "No readable file"}>
          {b.item.excerpt.length > 0 ? (
            <div className="p-3 rounded-xl bg-[#493214] border-2 border-[#140c04] space-y-2">
              {b.item.excerpt.map((r) => (
                <div key={r.line} className="flex items-start gap-2.5 font-mono-code text-xs">
                  <span className="text-[#ffba42] tabular-nums shrink-0 w-7 text-right">L{r.line}</span>
                  <span className="text-[#fff9ed] break-words">{r.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#6b4d2b]">The file is empty.</p>
          )}
        </Section>

        <Section title={`Ghosts on this building (${here.length})`}>
          {here.length === 0 && <p className="text-xs text-[#6b4d2b]">Nothing haunts this building.</p>}
          {here.map((g) => (
            <GhostCard key={g.id} ghost={g} onSelect={onSelect} onAction={onAction} />
          ))}
        </Section>
      </div>
    );
  };

  const crewDetail = (id: CrewId) => {
    const c = CREW_MEMBERS.find((m) => m.id === id);
    if (!c) return null;
    return (
      <div className="space-y-4">
        <div>
          <div className="text-xs font-bold text-[#6b4d2b] mb-1">Plaza · Crew</div>
          <h2 className="font-display text-xl font-extrabold text-[#261708]">{c.id}</h2>
        </div>
        <Section title="Form">
          <div className="text-sm font-extrabold text-[#261708]">{c.form}</div>
        </Section>
        <Section title="Proposed role (not locked)">
          <div className="text-sm font-bold text-[#b45309] leading-relaxed">{c.proposedRole}</div>
          <p className="text-xs text-[#593c1e] leading-relaxed">
            The crew becomes four custom agents with their own steering in spec task 8.
          </p>
        </Section>
      </div>
    );
  };

  const districtDetail = (id: DistrictId) => {
    const d = DISTRICTS[id];
    const inDistrict = buildings.filter((b) => b.district === id);
    const listed =
      id === "gate"
        ? ghosts.filter((g) => anchors.get(g.id)?.place === "gate")
        : id === "graveyard"
          ? ghosts.filter((g) => g.status === "buried")
          : ghosts.filter((g) => {
              const host = findHost(g, buildings);
              return host?.district === id && g.status === "open";
            });
    return (
      <div className="space-y-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#6b4d2b] mb-1">
            <span className="font-mono-code" style={{ color: d.accentHex }}>
              {d.tag}
            </span>
            <span aria-hidden="true">·</span>
            <span>{d.unitRule}</span>
          </div>
          <h2 className="font-display text-lg font-extrabold text-[#261708]">{d.name}</h2>
          <p className="mt-1 text-sm text-[#4a3219] leading-relaxed">{d.subtitle}</p>
        </div>

        {id === "plaza" && (
          <Section title="The crew (roles not locked)">
            {CREW_MEMBERS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelect({ type: "crew", id: c.id })}
                className="w-full text-left p-3 rounded-xl toy-subcard hover:bg-[#ffefc2] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-sm font-extrabold text-[#261708]">
                  <span>{c.id}</span>
                  <span className="text-xs text-[#6b4d2b] font-semibold">{c.form}</span>
                </div>
                <div className="text-xs text-[#593c1e] mt-1">{c.proposedRole}</div>
              </button>
            ))}
          </Section>
        )}

        {id !== "plaza" && (
          <Section
            title={
              id === "gate"
                ? `Waiting at the Gate (${listed.length})`
                : id === "graveyard"
                  ? `Buried (${listed.length})`
                  : `Open ghosts here (${listed.length})`
            }
          >
            {listed.length === 0 && <p className="text-xs text-[#6b4d2b]">None.</p>}
            {listed.map((g) => (
              <GhostCard key={g.id} ghost={g} onSelect={onSelect} onAction={onAction} />
            ))}
          </Section>
        )}

        {id !== "gate" && id !== "graveyard" && id !== "plaza" && (
          <Section title={`Buildings (${inDistrict.length})`}>
            {inDistrict.length === 0 && (
              <p className="text-xs text-[#6b4d2b]">
                Nothing in <span className="font-mono-code">{d.tag}</span> yet, so this lot stays empty. Buildings
                appear when the files exist.
              </p>
            )}
            {inDistrict.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelect({ type: "building", id: b.id })}
                className="w-full text-left p-2.5 rounded-xl toy-subcard hover:bg-[#ffefc2] transition-colors cursor-pointer"
              >
                <div className="text-xs font-extrabold text-[#261708]">{b.item.name}</div>
                <div className="font-mono-code text-[11px] text-[#6b4d2b] mt-0.5 truncate">{b.item.path}</div>
              </button>
            ))}
          </Section>
        )}
      </div>
    );
  };

  let body: ReactNode = null;
  if (selection.type === "ghost") {
    const g = ghosts.find((x) => x.id === selection.id);
    if (g) body = ghostDetail(g);
  } else if (selection.type === "building") body = buildingDetail(selection.id);
  else if (selection.type === "crew") body = crewDetail(selection.id);
  else body = districtDetail(selection.id);

  if (!body) return null;

  return (
    <aside className="fixed top-[66px] right-4 bottom-20 z-20 w-[390px] max-w-[calc(100vw-2rem)] toy-panel rounded-2xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b-[3px] border-[#140c04] bg-[#493214] text-white">
        <span className="font-display text-sm font-bold arcade-stroke-sm">Details</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="p-1 rounded-lg bg-[#63441b] border-2 border-[#140c04] text-[#fff9ed] hover:bg-[#7d5625] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4 city-scroll">{body}</div>
    </aside>
  );
}
