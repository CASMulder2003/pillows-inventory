import { useNewSpecification } from "../changes/SpecificationForm.jsx";
import {
  hotelLevels,
  suppliers,
  productById,
  catalogueRows,
} from "../data/inventory.js";
import {
  Button,
  Field,
  MoreFilters,
  Select,
  Table,
  Empty,
  Heading,
} from "../components/ui.jsx";
import { ProductRecord, ScopeSummary } from "../components/records.jsx";
import { initialFilters, levelName, productMatches } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

// Scope controls where totals are counted; search controls which products are shown.
export function Catalogue() {
  const {
    allowedHotels,
    catalogueScope,
    catalogueProducts, reviewing,
    data,
    filter,
    hotelId,
    nav,
    openProduct,
    scopeIds,
    scoped,
    scopedIds,
    setFilter,
    setFilters,
    visit,
  } = useWorkspace();
  const newItem = useNewSpecification(hotelId, null, (id) => openProduct(id, { allSpaces: true }));
  const sheets = [...new Set(catalogueProducts.flatMap((p) => p.sources?.map((s) => s.sheet) || []))].sort();
  const wholeHotel = !scopeIds.length && filter.floor === "all";
  const matches = catalogueRows(data, scopedIds, catalogueProducts, wholeHotel).filter((r) => {
    const p = productById(r.productId);
    return (
      (filter.kind === "all" || r.kind === filter.kind) &&
      (filter.category === "all" || p.category === filter.category) &&
      (filter.sheet === "all" || p.sources?.some((source) => source.sheet === filter.sheet)) &&
      productMatches(p, filter.query)
    );
  });
  const unplaced = matches.filter((r) => !r.spaceIds.length);
  const onlyUnplaced = wholeHotel && filter.unplaced;
  const rows = onlyUnplaced ? unplaced : matches;
  const units = rows
    .filter((r) => r.kind === "object")
    .reduce((n, r) => n + (r.quantity || 0), 0);
  const pending = rows.reduce((n, r) => n + r.uncounted, 0);
  const finishes = rows.filter((r) => r.kind === "finish").length;
  return (
    <>
      <Heading
        title={hotelId === "all" ? "Collection catalogue" : "Catalogue"}
        subtitle={hotelId === "all" ? `${allowedHotels.length} accessible hotels` : null}
        actions={<>
          <Button onClick={() => visit({ page: "suppliers" })}>Supplier directory</Button>
          {newItem.start && <Button primary aria-haspopup="dialog" onClick={() => newItem.start(filter.query.trim())}>
            {filter.kind === "finish" ? "New finish" : "New item"}
          </Button>}
        </>}
      />
      {newItem.dialog}
      <div className="pw-toolbar pw-list-toolbar">
      <div className="pw-catalogue-kinds pw-view-switch" role="group" aria-label="Catalogue type">
        {[["all", "All items"], ["object", "Objects"], ["finish", "Paint & finishes"]].map(([kind, label]) => (
          <Button key={kind} aria-pressed={filter.kind === kind} onClick={() => {
            setFilter("kind", kind);
            setFilter("category", "all");
          }}>{label}</Button>
        ))}
      </div>

        <Field label="Search the catalogue" className="search">
          <input
            type="search"
            placeholder="Item, paint code, reference or supplier"
            value={filter.query}
            onChange={(e) => setFilter("query", e.target.value)}
          />
        </Field>
        <MoreFilters values={[filter.category, filter.sheet, filter.floor]}>
          <Field label="Category">
            <Select label="Catalogue category" value={filter.category} onChange={(v) => setFilter("category", v)} options={[
              ["all", "All categories"],
              ...[...new Set(catalogueProducts.filter((p) => filter.kind === "all" || p.kind === filter.kind).map((p) => p.category))].map((category) => [category, category]),
            ]} />
          </Field>
          {reviewing && <Field label="Interior list">
            <Select label="Interior list" value={filter.sheet} onChange={(v) => setFilter("sheet", v)}
              options={[["all", "All areas"], ...sheets.map((sheet) => [sheet, sheet])]} />
          </Field>}
          <Field label="Floor">
            <Select
              label="Catalogue floor"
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
          <Button
            quiet
            onClick={() =>
              setFilters((x) => ({
                ...x,
                catalogue: {
                  ...initialFilters.catalogue,
                },
              }))
            }
          >
            Clear filters
          </Button>
        </MoreFilters>
      </div>
      <ScopeSummary />
      <div className="pw-results">
        <span>
          {reviewing ? rows.length + (rows.length === 1 ? " specification" : " specifications") :
            scoped.length + (scoped.length === 1 ? " space" : " spaces")}
          {filter.kind !== "finish" && (!reviewing || units > 0) ? " · " + units +
            (reviewing ? " recorded unit" : " installed object") + (units === 1 ? "" : "s") : ""}
          {pending > 0 && " · " + pending + (pending === 1 ? " count pending" : " counts pending")}
          {filter.kind !== "object" && !(reviewing && filter.kind === "finish")
            ? " · " + finishes + (finishes === 1 ? " finish" : " finishes")
            : ""}
        </span>
        {wholeHotel && (unplaced.length > 0 || onlyUnplaced) &&
          <Button aria-pressed={Boolean(onlyUnplaced)} onClick={() => setFilter("unplaced", !onlyUnplaced)}>
            {onlyUnplaced ? "Show all matches" : "Show unplaced (" + unplaced.length + ")"}
          </Button>}
        <span>{scopeIds.length ? "Selected spaces" : catalogueScope}</span>
      </div>
      {rows.length ? (
        <Table
          label="Catalogue totals"
          head={[
            "Item / specification",
            {
              label: "Quantity / use",
              className: "num",
            },
            {
              label: "Spaces",
              className: "num",
            },
            {
              label: "Supplier",
              className: "optional",
            },
            {
              label: "Issues",
              className: "num",
            },
          ]}
        >
          {rows.map((r) => {
            const p = productById(r.productId);
            const supplier = suppliers.find((s) => s.id === p.supplierId);
            return (
              <tr key={p.id} className="pw-clickable-row" onClick={(e) => {
                if (!e.target.closest("button, a, input, select")) openProduct(p.id);
              }}>
                <td>
                  <ProductRecord id={p.id} onOpen={openProduct} />
                </td>
                <td className="num">
                  {!r.spaceIds.length ? "Unplaced" : r.kind === "object"
                    ? r.quantity ? `${r.quantity} ${r.quantity === 1 ? "unit" : "units"}` : "To count"
                    : r.provisional === r.applications ? "To verify" : `${r.applications - r.provisional} confirmed`}
                  {r.uncounted > 0 && r.quantity > 0 && <small className="pw-pending">{r.uncounted} to count</small>}
                  {r.provisional > 0 && r.provisional !== r.applications && <small className="pw-pending">{r.provisional} to verify</small>}
                  {r.kind === "finish" && r.applications > r.provisional && (
                    <small
                      style={{
                        display: "block",
                      }}
                    >
                      {r.area === null ? "Area incomplete" : r.area + " m²"}
                    </small>
                  )}
                </td>
                <td className="num">{r.spaceIds.length}</td>
                <td className="optional">
                  {supplier ? <Button link onClick={() => visit({ page: "supplier", id: supplier.id })}>
                    {supplier.name}
                  </Button> : "—"}
                </td>
                <td className="num">
                  {r.issueCount > 0 ? (
                    <Button
                      link
                      onClick={() => {
                        setFilters((x) => ({
                          ...x,
                          issues: {
                            ...initialFilters.issues,
                            query: p.name,
                            productId: p.id,
                            spaceIds: scopedIds,
                          },
                        }));
                        nav("issues");
                      }}
                    >
                      {r.issueCount} open
                    </Button>
                  ) : (
                    "—"
                  )}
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
              catalogue: {
                ...initialFilters.catalogue,
              },
            }))
          }
        />
      )}
    </>
  );
}
