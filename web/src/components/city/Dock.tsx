import { useEffect, useRef, type ReactNode } from "react";
import type { DistrictDefinition, DistrictId } from "@/lib/city";

interface DockProps {
  districts: DistrictDefinition[];
  collapsed: boolean;
  labelsVisible: boolean;
  fogVisible: boolean;
  timeExpanded: boolean;
  timeMachine: ReactNode;
  onHeightChange: (height: number) => void;
  onToggle: () => void;
  onToggleTime: () => void;
  onFocusDistrict: (districtId: DistrictId) => void;
  onFocusWholeCity: () => void;
  onToggleLabels: () => void;
  onToggleFog: () => void;
}

export function Dock({
  districts,
  collapsed,
  labelsVisible,
  fogVisible,
  timeExpanded,
  timeMachine,
  onHeightChange,
  onToggle,
  onToggleTime,
  onFocusDistrict,
  onFocusWholeCity,
  onToggleLabels,
  onToggleFog,
}: DockProps) {
  const dock = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = dock.current;
    if (!element) return;
    const report = () => onHeightChange(Math.ceil(element.getBoundingClientRect().height));
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onHeightChange]);

  return (
    <aside ref={dock} className={`bottomDock ${collapsed ? "collapsed" : ""}`} aria-label="City controls">
      {!collapsed ? (
        <div className="dockRows">
          <div className="dockControls">
            <div className="districtStrip" aria-label="District focus">
              {districts.map((district) => (
                <button key={district.id} type="button" onClick={() => onFocusDistrict(district.id)}>
                  {district.name}
                </button>
              ))}
            </div>
            <div className="dockUtilities">
              <button type="button" onClick={onFocusWholeCity}>Whole city</button>
              <button type="button" onClick={onToggleLabels}>
                {labelsVisible ? "Hide labels" : "Show labels"}
              </button>
              <button type="button" onClick={onToggleFog} aria-pressed={fogVisible}>
                {fogVisible ? "Fog" : "Fog off"}
              </button>
              <button type="button" className="timeDockToggle" onClick={onToggleTime} aria-expanded={timeExpanded}>
                Time
              </button>
              <button type="button" className="dockToggle" onClick={onToggle} aria-expanded>
                Hide controls (H)
              </button>
            </div>
          </div>
          {timeExpanded ? <div className="timeDockRow">{timeMachine}</div> : null}
        </div>
      ) : (
        <button type="button" className="dockToggle" onClick={onToggle} aria-expanded={false}>
          Show controls (H)
        </button>
      )}
    </aside>
  );
}
