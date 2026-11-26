import { ChevronDown, ChevronUp, Compass, Eye, EyeOff } from "lucide-react";
import { DISTRICTS, DISTRICT_ORDER } from "@/city/layout";
import type { DistrictId } from "@/city/types";

interface BottomDockProps {
  collapsed: boolean;
  showLabels: boolean;
  activeDistrict: DistrictId | null;
  onToggleCollapsed: () => void;
  onToggleLabels: () => void;
  onJumpDistrict: (id: DistrictId) => void;
  onResetCamera: () => void;
}

export function BottomDock({
  collapsed,
  showLabels,
  activeDistrict,
  onToggleCollapsed,
  onToggleLabels,
  onJumpDistrict,
  onResetCamera,
}: BottomDockProps) {
  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
      <button
        type="button"
        onClick={onToggleCollapsed}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 rounded-t-xl bg-[#493214] border-[3px] border-b-0 border-[#140c04] text-[11px] font-bold text-[#fff9ed] hover:text-[#ffe14d] transition-colors cursor-pointer"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? "Show controls (H)" : "Hide controls (H)"}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl arcade-pill-brown">
          <button
            type="button"
            onClick={onResetCamera}
            className="arcade-btn-sky inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold arcade-stroke-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Whole city</span>
          </button>

          <button
            type="button"
            onClick={onToggleLabels}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#66461d] border-2 border-[#140c04] text-xs font-bold text-[#fff9ed] hover:bg-[#7d5625] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showLabels ? (
              <Eye className="w-3.5 h-3.5 text-[#7ee0ff]" />
            ) : (
              <EyeOff className="w-3.5 h-3.5 text-[#d7bf9a]" />
            )}
            <span>{showLabels ? "Hide labels" : "Show labels"}</span>
          </button>

          <span className="h-4 w-0.5 bg-[#140c04]/40 mx-0.5 hidden sm:inline-block" />

          <div className="flex flex-wrap items-center justify-center gap-1">
            {DISTRICT_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onJumpDistrict(id)}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold border-2 border-[#140c04] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeDistrict === id ? "bg-[#ffdf24] text-[#261708]" : "bg-[#fff9ed] text-[#261708] hover:bg-[#ffefc2]"
                }`}
              >
                {DISTRICTS[id].name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
