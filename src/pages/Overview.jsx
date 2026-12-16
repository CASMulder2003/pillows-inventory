import { getScope, aggregate, isActiveIssue, countObjects, hotelLevels } from "../data/inventory.js";
import { Button, Empty, Heading } from "../components/ui.jsx";
import { IssueCard, HistoryTable } from "../components/records.jsx";
import { FloorPlan } from "../map/FloorPlan.jsx";
import { buildFloorPlan } from "../map/geometry.js";
import { initialFilters, levelName } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

// Overview navigation resets destination filters to show the full hotel scope.
function useOverviewActions() {
  const { nav, setScopeIds, setFilters, setView } = useWorkspace();
  return {
    catalogue(kind = "all") {
      setScopeIds([]);
      setFilters((previous) => ({
        ...previous, catalogue: { ...initialFilters.catalogue, kind },
      }));
      nav("catalogue");
    },
    issues() {
      setFilters((previous) => ({ ...previous, issues: { ...initialFilters.issues } }));
      nav("issues");
    },
    spaces(view = "plan", type = "all") {
      setView(view);
      setFilters((previous) => ({ ...previous, spaces: { ...initialFilters.spaces, type } }));
      nav("spaces");
    },
  };
}

function SummaryMetric({ value, label, attention = false }) {
  return (
    <div className={`pw-dashboard-metric${attention ? " attention" : ""}`}>
      <span className="pw-metric-label">{label}</span>
      <strong className="pw-metric-value">{value.toLocaleString("en-GB")}</strong>
    </div>
  );
}

// Use the same geometry as the full map; thumbnails add no competing controls.
export function HotelPlanThumbnail({ hotelId, spaces }) {
  const levels = hotelLevels(hotelId);
  const level = levels.find((item) => item.id === "G") || levels[0];
  const plan = buildFloorPlan(spaces.filter((space) => space.floor === level.id), level, hotelId);
  return (
    <svg className="pw-hotel-plan-preview" viewBox={`0 0 ${plan.width} ${plan.height}`}
      aria-hidden="true" focusable="false">
      {(plan.context || []).map((region, index) =>
        <path key={index} className="pw-preview-context" d={region.path} fillRule="evenodd" />)}
      <path className="pw-preview-outline" d={plan.outline} fillRule="evenodd" />
      {plan.shapes.map((shape) => <path key={shape.spaceId} d={shape.path} fillRule="evenodd" />)}
    </svg>
  );
}

function CollectionOverview() {
  const { accessibleData, allowedHotels, data, switchHotel, catalogueProducts, openIssues } = useWorkspace();
  const actions = useOverviewActions();
  const properties = allowedHotels.map((hotel) => {
    const spaces = getScope(accessibleData, hotel.id);
    const ids = new Set(spaces.map((space) => space.id));
    return {
      ...hotel,
      spaces,
      objects: spaces.reduce((total, space) => total + countObjects(space), 0),
      finishes: (hotel.id === "ams" ? catalogueProducts.filter((p) => p.hotelId === hotel.id) :
        aggregate(data, [...ids])).filter((row) => row.kind === "finish").length,
      issues: data.issues.filter((issue) => ids.has(issue.spaceId) && isActiveIssue(issue)).length,
    };
  });
  return (
    <div className="pw-dashboard">
      <Heading title="Your hotels"
        actions={<Button onClick={() => actions.catalogue()}>Combined catalogue</Button>} />
      <div className="pw-dashboard-metrics" aria-label="Collection totals">
        <SummaryMetric value={properties.reduce((total, hotel) => total + hotel.objects, 0)} label="Counted units" />
        <SummaryMetric value={catalogueProducts.filter((row) => row.kind === "finish").length} label="Finish specifications" />
        <SummaryMetric value={openIssues.length} label="Outstanding issues" attention={openIssues.length > 0} />
      </div>
      <div className="pw-sectionbar pw-collection-heading">
        <h2>Choose a property</h2>
        <span>{allowedHotels.length} hotels</span>
      </div>
      <div className="pw-hotel-cards">
        {properties.map((hotel) => (
          <button type="button" className="pw-hotel-card" key={hotel.id}
            aria-label={`Open ${hotel.name}`} onClick={() => switchHotel(hotel.id)}>
            <span className="pw-hotel-card-header">
              <span className="pw-hotel-card-name">
                <span className="pw-hotel-card-city">{hotel.name}</span>
                <span className="pw-hotel-card-property">{hotel.property}</span>
                  {hotel.id !== "ams" && <small className="pw-muted">Sample data</small>}
              </span>
              <HotelPlanThumbnail hotelId={hotel.id} spaces={hotel.spaces} />
            </span>
            <span className="pw-hotel-card-totals">
                <span><strong>{hotel.id === "ams" && !hotel.objects ? "—" : hotel.objects.toLocaleString("en-GB")}</strong> units counted</span>
              <span><strong>{hotel.finishes}</strong> finishes</span>
              <span className={hotel.issues ? "has-issues" : ""}><strong>{hotel.issues}</strong> open issues</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Overview() {
  const {
    data, floor, hotel, hotelId, hotelSpaceIds, hotelSpaces, nav, openIssues,
    openSpace, planFocus, planPage, planQuery, setFloor, setPlanFocus,
    setPlanPage, setPlanQuery, totals, reviewing, catalogueProducts,
  } = useWorkspace();
  const actions = useOverviewActions();
  if (hotelId === "all") return <CollectionOverview />;
  const unverified = hotelSpaces.filter((space) => !space.verified).length;
  const touched = [...new Set(data.history.map((entry) => entry.spaceId))];
  const shortcuts = hotelSpaces.filter((s) => touched.includes(s.id) || s.finishes.length ||
    Object.values(s.items).some((n) => n === null || n > 0));
  const rank = (s) => touched.includes(s.id) ? touched.indexOf(s.id) :
    touched.length + (s.type === "Guest room" ? 0 : 1);
  shortcuts.sort((a, b) => rank(a) - rank(b));
  const recorded = hotelSpaces.reduce((total, space) => total + countObjects(space), 0);
  return (
    <div className="pw-dashboard">
      <Heading title={hotel.property} subtitle={`${hotel.name} · ${reviewing ? "Property overview" : "Sample data"}`}
        actions={<Button onClick={() => actions.spaces("list")}>Space list</Button>} />
      <div className="pw-dashboard-metrics" aria-label="Hotel totals">
        <SummaryMetric value={reviewing ? catalogueProducts.filter((p) => p.kind === "object").length : recorded}
          label={reviewing ? "Object specifications" : "Installed objects"} />
        <SummaryMetric value={(reviewing ? catalogueProducts : totals).filter((row) => row.kind === "finish").length}
          label="Finish specifications" />
        <SummaryMetric value={openIssues.length} label="Outstanding issues"
          attention={openIssues.length > 0} />
      </div>
      <div className="pw-dashboard-grid">
        <section className="pw-dashboard-plan" aria-label="Explore the property">
          <div className="pw-sectionbar">
            <h2>Explore the property</h2>
            <Button link onClick={() => actions.spaces()}>Explore all spaces</Button>
          </div>
          <FloorPlan page={planPage} onPage={setPlanPage} query={planQuery} onQuery={setPlanQuery}
            focusId={planFocus} onFocus={setPlanFocus} data={data} hotelId={hotelId}
            floor={floor} onFloor={setFloor} openSpace={openSpace} compact />
        </section>
        {reviewing && <section className="pw-dashboard-attention pw-interior" aria-label="Quick access">
          <div className="pw-sectionbar"><h2>Quick access</h2>
            <Button link onClick={() => actions.spaces("list", "populated")}>With inventory</Button>
          </div>
          {shortcuts.slice(0, 12).map((s) => <Button key={s.id} className="pw-area-link" onClick={() => openSpace(s.id)}>
            <span>{s.name}</span><small>{levelName(s.hotelId, s.floor)} ›</small>
          </Button>)}
        </section>}
        {(!reviewing || openIssues.length > 0) && <section className="pw-dashboard-attention" aria-label="Needs attention">
          <div className="pw-sectionbar">
            <h2>Needs attention</h2>
            <Button link onClick={actions.issues}>View all issues</Button>
          </div>
          {openIssues.slice(0, 3).map((issue) => <IssueCard key={issue.id} issue={issue} />)}
          {!openIssues.length && <Empty title="All clear" text="No outstanding issues in this hotel." />}
        </section>}
      </div>
      {(!reviewing || data.history.some((entry) => hotelSpaceIds.includes(entry.spaceId))) && <section className="pw-dashboard-history">
        <div className="pw-sectionbar">
          <h2>Recent activity</h2>
          <Button link onClick={() => nav("history")}>Full history</Button>
        </div>
        <HistoryTable rows={data.history.filter((entry) => hotelSpaceIds.includes(entry.spaceId))
          .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)} />
      </section>}
      {!reviewing && unverified > 0 && <div className="pw-record-review">
        <span><strong>{unverified} spaces</strong> still need an inventory check.</span>
        <Button link onClick={() => actions.spaces("list", "unverified")}>Review unchecked spaces</Button>
      </div>}
    </div>
  );
}
