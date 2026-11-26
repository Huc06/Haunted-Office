import { RotateCcw, X } from "lucide-react";
import type { Ghost } from "@/lib/ghost";
import type { PreviewLogEntry } from "@/city/types";
import { ACTION_LABEL } from "./labels";

interface LedgerModalProps {
  open: boolean;
  ghosts: Ghost[];
  log: PreviewLogEntry[];
  onClose: () => void;
  onSelectGhost: (ghostId: string) => void;
  onRevive: (ghostId: string) => void;
}

export function LedgerModal({ open, ghosts, log, onClose, onSelectGhost, onRevive }: LedgerModalProps) {
  if (!open) return null;
  const buried = ghosts.filter((g) => g.status === "buried");
  const entries = [...log].reverse();
  const source = (id: string) => ghosts.find((g) => g.id === id)?.source ?? "";

  const select = (id: string) => {
    onSelectGhost(id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#140c04]/55">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Keeper's log"
        className="w-full max-w-2xl max-h-[82vh] toy-panel rounded-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b-[3px] border-[#140c04] bg-[#493214] text-white">
          <div>
            <h2 className="font-display text-lg font-extrabold arcade-stroke-sm">Keeper&apos;s log</h2>
            <p className="text-xs text-[#f2dfc0] mt-0.5">
              Buried ghosts with their reasons, and every action taken in this tab.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close the Keeper's log"
            className="p-2 rounded-lg bg-[#63441b] border-2 border-[#140c04] text-[#fff9ed] hover:bg-[#7d5625] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 city-scroll">
          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold text-[#0369a1]">In the Graveyard ({buried.length})</h3>
            {buried.length === 0 ? (
              <p className="text-xs text-[#6b4d2b]">No ghost is buried.</p>
            ) : (
              <div className="divide-y-2 divide-[#3c2710]/15 rounded-xl toy-subcard overflow-hidden">
                {buried.map((g) => (
                  <div key={g.id} className="flex items-center justify-between gap-4 p-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => select(g.id)}
                        className="text-sm font-extrabold text-[#261708] hover:text-[#b45309] text-left truncate block cursor-pointer"
                      >
                        {g.id}: {g.reason ?? "no reason recorded"}
                      </button>
                      <div className="font-mono-code text-[11px] font-semibold text-[#8c4a00] truncate mt-0.5">
                        {g.source}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRevive(g.id)}
                      className="arcade-btn-sky inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold arcade-stroke-sm shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Revive</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-extrabold text-[#15803d]">Actions in this tab ({entries.length})</h3>
            <p className="text-xs text-[#6b4d2b]">
              Preview only. Nothing here is sent or saved until the city calls the MCP server (spec task 6).
            </p>
            {entries.length > 0 && (
              <div className="divide-y-2 divide-[#3c2710]/15 rounded-xl toy-subcard overflow-hidden">
                {entries.map((e) => (
                  <div key={e.id} className="p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => select(e.ghostId)}
                        className="font-extrabold text-[#261708] hover:text-[#b45309] cursor-pointer"
                      >
                        {ACTION_LABEL[e.action]} · {e.ghostId}
                      </button>
                      <span className="tabular-nums font-semibold text-[#6b4d2b]">{e.at}</span>
                    </div>
                    <div className="font-mono-code text-[11px] font-semibold text-[#8c4a00]">{source(e.ghostId)}</div>
                    <p className="text-[#593c1e]">{e.note}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
