import { useState } from "react";
import { hotelLevels, isActiveIssue, countObjects } from "../data/inventory.js";
import { SpaceForm } from "../changes/SpaceForm.jsx";
import {
  Button,
  Icon,
  MoreFilters,
  Field,
  Select,
  Table,
  Checkbox,
  Empty,
  Status,
  Heading,
} from "../components/ui.jsx";
import { FloorPlan } from "../map/FloorPlan.jsx";
import { initialFilters, levelName, matchingSpaces } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

// List and plan are two views of the same spaces and selection.
export function Spaces() {
  const {
    data,
    filter,
    floor,
    hotelId,
    hotelSpaces,
    labelSpace,
    openForm,
    openSpace,
    planFocus,
    planPage,
    planQuery,
    selectMode,
    selected,
    selectedTotals,
    setFilter,
    setFilters,
    setFloor,
    setPlanFocus,
    setPlanPage,
    setPlanQuery,
    setSelectMode,
    setSelected,
    setSort,
    setView,
    sort,
    toggle,
    view,
  } = useWorkspace();
  const imported = hotelSpaces.some((s) => "interiorSheet" in s);
  const [editor, setEditor] = useState(null);
  function matchesType(s) {
    if (filter.type === "unverified") return !s.verified;
    if (filter.type === "unmapped") return s.unmapped;
    if (filter.type === "populated") return s.finishes.length > 0 ||
      Object.values(s.items).some((n) => n === null || n > 0);
    return filter.type === "all" || s.type === filter.type;
  }
  const visible = matchingSpaces(hotelSpaces, filter.query)
    .filter(
      (s) =>
        (filter.floor === "all" || s.floor === filter.floor) &&
        matchesType(s),
    )
    .sort(
      (a, b) =>
        sort.dir *
        (sort.key === "quantity"
          ? countObjects(a) - countObjects(b)
          : a.name.localeCompare(b.name, undefined, {
              numeric: true,
            })),
    );
  // Carry the location/search context between two views of the same inventory.
  function changeView(next) {
    if (next === view) return;
    if (next === "plan") {
      if (filter.floor !== "all") setFloor(filter.floor);
      setPlanQuery(filter.query);
      setPlanFocus(null);
      setPlanPage(0);
    } else {
      setFilters((previous) => ({ ...previous, spaces: {
        ...previous.spaces, floor: planQuery.trim() ? "all" : floor, query: planQuery,
      } }));
    }
    setView(next);
  }
  const all =
    visible.length > 0 && visible.every((s) => selected.includes(s.id));
  return (
    <>
      {
        <Heading
          title={"Spaces"}
          subtitle={null}
          actions={
            <div className="pw-actions">
              <div className="pw-view-switch">
                <Button
                  aria-pressed={view === "list"}
                  onClick={() => changeView("list")}
                >
                  List
                </Button>
                <Button
                  aria-pressed={view === "plan"}
                  onClick={() => changeView("plan")}
                >
                  Floor plan
                </Button>
              </div>
              <Button primary onClick={() => setEditor({})}>Add space</Button>
              {view === "plan" && (
                <Button
                  aria-pressed={selectMode}
                  onClick={() => setSelectMode((x) => !x)}
                >
                  {selectMode ? "Done selecting" : "Select multiple spaces"}
                </Button>
              )}
            </div>
          }
        />
      }
      {editor && <SpaceForm space={editor.space} close={() => setEditor(null)} />}
      {selected.length > 0 && (
        <div className="pw-batch">
          <strong>
            {selected.length} {selected.length === 1 ? "space" : "spaces"}{" "}
            selected
          </strong>
          <Button primary onClick={selectedTotals}>
            View combined totals
          </Button>
          <Button onClick={() => openForm("add", { spaceIds: selected })}>
            Add item to selection
          </Button>
          <Button onClick={() => setSelected([])}>Clear selection</Button>
        </div>
      )}
      {view === "list" ? (
        <>
          <div className="pw-toolbar pw-list-toolbar">
            <Field label="Find a space" className="search">
              <input
                type="search"
                value={filter.query}
                placeholder="Room number or space name"
                onChange={(e) => setFilter("query", e.target.value)}
              />
            </Field>
            <MoreFilters values={[filter.floor, filter.type]}>
              <Field label="Floor">
                <Select
                  label="Space floor"
                  value={filter.floor}
                  onChange={(v) => setFilter("floor", v)}
                  options={[
                    ["all", "All levels"],
                    ...hotelLevels(hotelId).map((l) => [
                      l.id,
                      levelName(hotelId, l.id),
                    ]),
                  ]}
                />
              </Field>
              <Field label="Space type">
                <Select
                  label="Space type"
                  value={filter.type}
                  onChange={(v) => setFilter("type", v)}
                  options={[
                    ["all", "All types"],
                    ["populated", "With inventory"],
                    ...(hotelSpaces.some((s) => s.unmapped) ? [["unmapped", "Off plan"]] : []),
                    ["Guest room", "Guest rooms"],
                    ["Corridor", "Corridors"],
                    ["Service", "Service spaces"],
                    ["Public space", "Public spaces"],
                    ["Outdoor", "Outdoor and roof zones"],
                    ["unverified", "Not verified"],
                  ]}
                />
              </Field>
              <Button
                quiet
                onClick={() =>
                  setFilters((x) => ({
                    ...x,
                    spaces: {
                      ...initialFilters.spaces,
                    },
                  }))
                }
              >
                Clear filters
              </Button>
            </MoreFilters>
          </div>
          <div className="pw-results">
            <span>{visible.length} matching {visible.length === 1 ? "space" : "spaces"}</span>
          </div>
          {visible.length ? (
            <Table
              label="Spaces"
              head={[
                {
                  label: (
                    <Checkbox
                      label="Select all matching spaces"
                      checked={all}
                      mixed={
                        !all && visible.some((s) => selected.includes(s.id))
                      }
                      onChange={(value) =>
                        setSelected(
                          value
                            ? [
                                ...new Set([
                                  ...selected,
                                  ...visible.map((s) => s.id),
                                ]),
                              ]
                            : selected.filter(
                                (id) => !visible.some((s) => s.id === id),
                              ),
                        )
                      }
                    />
                  ),
                  className: "select-col",
                },
                {
                  label: (
                    <Button
                      onClick={() =>
                        setSort((s) => ({
                          key: "name",
                          dir: s.key === "name" ? -s.dir : 1,
                        }))
                      }
                    >
                      Space ↕
                    </Button>
                  ),
                },
                { label: "Floor", className: "pw-large-floor" },
                {
                  label: (
                    <Button
                      onClick={() =>
                        setSort((s) => ({
                          key: "quantity",
                          dir: s.key === "quantity" ? -s.dir : -1,
                        }))
                      }
                    >
                      Objects ↕
                    </Button>
                  ),
                  className: "num",
                },
                {
                  label: "Finishes",
                  className: "num",
                },
                {
                  label: "Condition",
                  className: "optional",
                },
                { label: "Edit", className: "pw-edit-col" },
              ]}
            >
              {visible.map((s) => {
                const toCount = Object.values(s.items).filter((qty) => qty === null).length;
                const toReview = s.finishes.filter((f) => f.provisional).length;
                const n = data.issues.filter(
                  (i) => isActiveIssue(i) && i.spaceId === s.id,
                ).length;
                return (
                  <tr
                    key={s.id}
                    className={`pw-clickable-row ${selected.includes(s.id) ? "selected" : ""}`}
                    onClick={(e) => {
                      if (!e.target.closest("button, a, input, select, .select-col")) openSpace(s.id);
                    }}
                  >
                    <td className="select-col">
                      <Checkbox
                        label={`Select ${labelSpace(s)}`}
                        checked={selected.includes(s.id)}
                        onChange={() => toggle(s.id)}
                      />
                    </td>
                    <td>
                      <Button link onClick={() => openSpace(s.id)}>
                        {labelSpace(s)}
                      </Button>
                      <small
                        style={{
                          display: "block",
                        }}
                      >
                        {s.type}{s.unmapped ? " · Off plan" : ""}
                        <span className="pw-small-floor">{levelName(s.hotelId, s.floor)}</span>
                      </small>
                    </td>
                    <td className="pw-large-floor">{levelName(s.hotelId, s.floor)}</td>
                    <td className="num">
                      {countObjects(s) || (imported ? "—" : 0)}
                      {toCount > 0 && <div><small>{toCount} to count</small></div>}
                    </td>
                    <td className="num">
                      {s.finishes.length - toReview || (imported ? "—" : 0)}
                      {toReview > 0 && <div><small>{toReview} to review</small></div>}
                    </td>
                    <td className="optional">
                      {n ? (
                        <Status value="Open" />
                      ) : !s.verified ? (
                        <Status value="Unknown" />
                      ) : (
                        <span className="pw-muted">No issues reported</span>
                      )}
                      {n > 0 && (
                        <small>
                          {" "}
                          {n} issue{n === 1 ? "" : "s"}
                        </small>
                      )}
                    </td>
                    <td className="pw-edit-col">
                      <Button quiet aria-label={`Edit ${labelSpace(s)}`} onClick={() => setEditor({ space: s })}>
                        <Icon name="edit" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <Empty
              clear={() =>
                setFilters((x) => ({
                  ...x,
                  spaces: {
                    ...initialFilters.spaces,
                  },
                }))
              }
            />
          )}
        </>
      ) : (
        <>
          <FloorPlan
            page={planPage}
            onPage={setPlanPage}
            query={planQuery}
            onQuery={setPlanQuery}
            focusId={planFocus}
            onFocus={setPlanFocus}
            data={data}
            hotelId={hotelId}
            floor={floor}
            onFloor={setFloor}
            openSpace={openSpace}
            selected={selected}
            selectMode={selectMode}
            onSelect={toggle}
          />
        </>
      )}
    </>
  );
}
