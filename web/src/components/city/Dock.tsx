import type { DistrictDefinition } from "@/lib/city";

interface DockProps {
  districts: DistrictDefinition[];
  collapsed: boolean;
  labelsVisible: boolean;
  fogVisible: boolean;
  onToggle: () => void;
  onFocusDistrict: (district: DistrictDefinition) => void;
  onFocusWholeCity: () => void;
  onToggleLabels: () => void;
  onToggleFog: () => void;
}

export function Dock({
  districts,
  collapsed,
  labelsVisible,
  fogVisible,
  onToggle,
  onFocusDistrict,
  onFocusWholeCity,
  onToggleLabels,
  onToggleFog,
}: DockProps) {
  return (
    <aside className={`bottomDock ${collapsed ? "collapsed" : ""}`} aria-label="City controls">
      <button
        type="button"
        className="dockToggle"
        onClick={onToggle}
        aria-expanded={!collapsed}
      >
        {collapsed ? "Show controls (H)" : "Hide controls (H)"}
      </button>
      {!collapsed ? (
        <>
          <div className="dockGroup">
            <span>District focus</span>
            {districts.map((district) => (
              <button key={district.id} type="button" onClick={() => onFocusDistrict(district)}>
                {district.name}
              </button>
            ))}
          </div>
          <div className="dockGroup">
            <button type="button" onClick={onFocusWholeCity}>
              Whole city
            </button>
            <button type="button" onClick={onToggleLabels}>
              {labelsVisible ? "Hide labels" : "Show labels"}
            </button>
            <button type="button" onClick={onToggleFog} aria-pressed={fogVisible}>
              {fogVisible ? "Fog" : "Fog off"}
            </button>
          </div>
        </>
      ) : null}
    </aside>
  );
}
