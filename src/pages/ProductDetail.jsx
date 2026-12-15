import { useState } from "react";
import { suppliers, productById, spaceById, aggregate } from "../data/inventory.js";
import { Button, Table, Empty, Heading, Field, Select } from "../components/ui.jsx";
import { HistoryTable, InventoryActions } from "../components/records.jsx";
import { ProductPhotos } from "../media/Media.jsx";
import { levelName } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";
import { SupplierContact, Website } from "./Suppliers.jsx";

const supplierFor = (id) => suppliers.find((s) => s.id === id);

function SourceRows({ sources }) {
  if (!sources?.length) return null;
  const rows = sources.map(({ sheet, row, code }) =>
    [sheet, "row " + row, code].filter(Boolean).join(" · "));
  return rows.length === 1 ? <p className="pw-definition">Interior list · {rows[0]}</p> :
    <details className="pw-source-rows">
      <summary>Interior list · {rows.length} references</summary>
      {rows.map((entry) => <p key={entry}>{entry}</p>)}
    </details>;
}

function Components({ parts, openSupplier }) {
  if (!parts?.length) return null;
  return (
    <section className="pw-product-parts">
      <h3>Components & materials</h3>
      {parts.map((part, index) => {
        const supplier = supplierFor(part.supplierId);
        return (
          <div className="pw-product-part" key={index}>
            <div>
              <strong>{part.name}</strong>
              {part.row && <small className="pw-muted"> · Row {part.row}</small>}
              <p>{[part.description, part.colour, part.dimensions].filter(Boolean).join(" · ")}</p>
            </div>
            {supplier && <Button link onClick={() => openSupplier(supplier.id)}>{supplier.name}</Button>}
          </div>
        );
      })}
    </section>
  );
}

function EditSpecification({ product, close }) {
  const { review, updateProduct, setNotice } = useWorkspace();
  const [draft, setDraft] = useState(product);
  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  function save(e) {
    e.preventDefault();
    updateProduct({ ...draft, name: draft.name.trim() });
    setNotice("Specification updated in every linked space. Save a copy to keep your changes.");
    close();
  }
  return (
    <form className="pw-form" onSubmit={save}>
      <h2>Edit specification</h2>
      <p>Changes apply to every space using this item. To change one room, edit its contents or finishes there.</p>
      <div className="pw-form-grid">
        {[["name", "Name"], ["code", "Reference"], ["dimensions", "Dimensions"],
          ["colour", "Colour"], ["finish", "Finish"]].map(([key, label]) =>
          <Field key={key} label={label}>
            <input aria-label={label} value={draft[key] || ""} required={key === "name"}
              onChange={(e) => set(key, e.target.value)} />
          </Field>)}
        <Field label="Supplier">
          <Select label="Supplier" value={draft.supplierId} onChange={(id) => set("supplierId", id)}
            options={review.pack.suppliers.map((s) => [s.id, s.name])} />
        </Field>
      </div>
      <Field label="Description">
        <textarea aria-label="Description" value={draft.description || ""}
          onChange={(e) => set("description", e.target.value)} />
      </Field>
      <div className="pw-actions">
        <Button type="submit" primary disabled={!draft.name.trim()}>Save specification</Button>
        <Button onClick={close}>Cancel</Button>
      </div>
    </form>
  );
}

function Specification({ product: p, row, openSupplier }) {
  const { setRoute } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const imported = p.hotelId === "ams";
  if (editing) return <EditSpecification product={p} close={() => setEditing(false)} />;
  return (
    <div className="pw-detail-grid">
      <section>
        <div className="pw-sectionbar">
          <h2>{p.kind === "finish" ? "Finish" : "Product"} specification</h2>
          {imported && <Button onClick={() => setEditing(true)}>Edit specification</Button>}
        </div>
        <div className="pw-product-sheet">
          <ProductPhotos key={p.id} product={p} />
          <div>
            {p.description && <p className="pw-product-description">{p.description}</p>}
            <dl className="pw-specs">
              <dt>Reference</dt><dd>{p.code || "Not recorded"}</dd>
              {p.dimensions && <><dt>{p.kind === "finish" && !imported ? "Pack size" : "Dimensions"}</dt><dd>{p.dimensions}</dd></>}
              {p.surface && <><dt>Surface</dt><dd>{p.surface}</dd></>}
              {p.colour && <><dt>Colour</dt><dd>{p.colour}</dd></>}
              {p.finish && <><dt>Finish</dt><dd>{p.finish}</dd></>}
              {p.kind === "finish" && <><dt>Recorded area</dt>
                <dd>{row?.area == null || row.provisional ? "To be measured" : row.area + " m²"}</dd></>}
              {p.website && <><dt>Product link</dt><dd><Website url={p.website} /></dd></>}
            </dl>
            {typeof p.notes === "string" && p.notes && <p className="pw-definition">{p.notes}</p>}
            {imported ? <SourceRows sources={p.sources} /> :
              <p className="pw-definition">Illustrative products and photographs.</p>}
          </div>
        </div>
        <Components parts={p.components} openSupplier={openSupplier} />
      </section>
      <aside>
        <SupplierContact supplier={supplierFor(p.supplierId)} />
        {row?.spaceIds.length > 0 && <Button className="pw-product-locations"
          onClick={() => setRoute((r) => ({ ...r, tab: "locations", locationHotel: null }))}>
          View all locations
        </Button>}
        {p.hotelId && !row?.spaceIds.length &&
          <p className="pw-definition">Listed in the interior inventory. No space is linked in this view.</p>}
      </aside>
    </div>
  );
}

function LocationCount({ product, space }) {
  if (product.kind === "object") return space.items[product.id] ?? "To count";
  return space.finishes.filter((f) => f.productId === product.id).map((f) => (
    <div key={f.id}>{f.surface} · {f.provisional ? "To verify" : f.area == null ? "Area unknown" : f.area + " m²"}</div>
  ));
}

// Only positive, recorded object counts can be replaced in bulk.
function Locations({ product, spaces }) {
  const { labelSpace, openForm, openSpace, visit } = useWorkspace();
  const objects = product.kind === "object";
  const counted = objects ? spaces.filter((s) => s.items[product.id] > 0) : [];
  function reviewActions(s) {
    if (objects && s.items[product.id] === null)
      return <Button onClick={() => openForm("add", { productId: product.id, spaceIds: [s.id] })}>Record quantity</Button>;
    const pending = s.finishes.filter((f) => f.productId === product.id && f.provisional);
    if (pending.length) return pending.map((f) =>
      <Button key={f.id} onClick={() => visit({ page: "finish", spaceId: s.id, finishId: f.id })}>
        {pending.length > 1 ? "Review " + f.surface : "Review finish"}
      </Button>);
    return <InventoryActions productId={product.id} spaceIds={[s.id]} />;
  }
  if (!spaces.length) return <Empty title="No linked spaces" text="Add this item from a space when its location is known." />;
  return (
    <>
      <div className="pw-sectionbar">
        <h2>{objects ? "Linked spaces" : "Linked surfaces"}</h2>
        {counted.length > 0 && (
          <Button primary onClick={() => openForm("replace", {
            productId: product.id, spaceIds: counted.map((s) => s.id),
          })}>
            Record replacement in {counted.length} {counted.length === 1 ? "space" : "spaces"}
          </Button>
        )}
      </div>
      <Table label="Item locations" head={[
        "Space", "Floor", { label: objects ? "Quantity" : "Surface / area", className: "num" },
        { label: "Action", className: "action-col" },
      ]}>
        {spaces.map((s) => (
          <tr key={s.id}>
            <td>
              <Button link onClick={() => openSpace(s.id)}>{labelSpace(s)}</Button>
              {s.itemLabels?.[product.id] && <div><small>{s.itemLabels[product.id]}</small></div>}
            </td>
            <td>{levelName(s.hotelId, s.floor)}</td>
            <td className="num"><LocationCount product={product} space={s} /></td>
            <td className="action-col">{reviewActions(s)}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

// Display confirmed quantities independently from unverified links and missing locations.
function Quantity({ product, row, spaces }) {
  if (!spaces.length) return "No linked spaces";
  if (product.kind === "finish") {
    const linked = spaces.reduce((sum, s) => sum + s.finishes.filter((f) => f.productId === product.id).length, 0);
    return <><b>{linked}</b> {linked === 1 ? "surface" : "surfaces"}{row.provisional > 0 && " · " + row.provisional + " to verify"}</>;
  }
  return <>{row.quantity > 0 && <><b>{row.quantity}</b> {row.quantity === 1 ? "unit" : "units"}</>}
    {row.uncounted > 0 && <>{row.quantity > 0 && " · "}<b>{row.uncounted}</b> {row.uncounted === 1 ? "space" : "spaces"} to count</>}</>;
}

export function ProductDetail() {
  const { allowedHotels, data, hotelId, hotelSpaceIds, route, setRoute, trail, visit, wholeScope } = useWorkspace();
  const p = productById(route.id);
  const ids = (route.all ? hotelSpaceIds : route.scope || hotelSpaceIds).filter((id) => hotelSpaceIds.includes(id));
  const row = aggregate(data, ids).find((r) => r.productId === p.id);
  const locs = data.spaces.filter((s) => row?.spaceIds.includes(s.id));
  const displayLocs = route.locationHotel ? locs.filter((s) => s.hotelId === route.locationHotel) : locs;
  const fromRoom = trail.at(-1)?.page === "space" ? spaceById(data, trail.at(-1).id) : null;
  const roomQty = fromRoom?.items[p.id];
  const openSupplier = (id) => visit({ page: "supplier", id });
  const supplier = supplierFor(p.supplierId);
  return (
    <>
      <Heading title={p.name} subtitle={[p.code, p.category, fromRoom?.itemLabels?.[p.id], fromRoom && "From " + fromRoom.name,
        fromRoom && p.kind === "object" && (roomQty == null ? "Quantity to check" : roomQty + " installed")].filter(Boolean).join(" · ")}
        actions={supplier && <Button onClick={() => openSupplier(supplier.id)}>Supplier details</Button>} />
      {route.scoped && (
        <div className="pw-batch">
          <strong>{route.all ? wholeScope : "Catalogue scope"} · {locs.length} locations</strong>
          <Button onClick={() => setRoute((r) => ({ ...r, all: !r.all, locationHotel: null }))}>
            {route.all ? "Use selected spaces" : hotelId === "all" ? "Show all accessible hotels" : "Show entire hotel"}
          </Button>
        </div>
      )}
      <div className="pw-room-metrics">
        <span><Quantity product={p} row={row} spaces={locs} /></span>
        {locs.length > 0 && locs.length !== row?.uncounted && <span><b>{locs.length}</b> {locs.length === 1 ? "space" : "spaces"}</span>}
        <span><b>{row?.issueCount || 0}</b> {row?.issueCount === 1 ? "open issue" : "open issues"}</span>
        <span>{route.scoped && !route.all ? "Current catalogue scope" : wholeScope}</span>
      </div>
      <div className="pw-tabs">
        {[["details", "Specification & ordering"], ["locations", "Locations"], ["history", "Item history"]].map(([tab, label]) => (
          <Button key={tab} aria-pressed={route.tab === tab} onClick={() => setRoute((r) => ({ ...r, tab }))}>{label}</Button>
        ))}
      </div>
      {route.tab === "details" ? <Specification product={p} row={row} openSupplier={openSupplier} /> :
        route.tab === "locations" ? (
          <>
            {hotelId === "all" && (
              <Table label="Item totals by hotel" head={["Hotel", "Quantity / use", { label: "Spaces", className: "num" }, "Locations"]}>
                {allowedHotels.filter((h) => !p.hotelId || h.id === p.hotelId).map((h) => {
                  const inHotel = locs.filter((s) => s.hotelId === h.id);
                  const total = aggregate(data, inHotel.map((s) => s.id)).find((r) => r.productId === p.id);
                  return (
                    <tr key={h.id} className={route.locationHotel === h.id ? "selected" : ""}>
                      <td>{h.name}</td>
                      <td><Quantity product={p} row={total} spaces={inHotel} /></td>
                      <td className="num">{inHotel.length}</td>
                      <td><Button aria-pressed={route.locationHotel === h.id}
                        onClick={() => setRoute((r) => ({ ...r, locationHotel: r.locationHotel === h.id ? null : h.id }))}>
                        {route.locationHotel === h.id ? "Show all hotels" : "View spaces"}
                      </Button></td>
                    </tr>
                  );
                })}
              </Table>
            )}
            <Locations product={p} spaces={displayLocs} />
          </>
        ) : <HistoryTable rows={data.history.filter((e) =>
          (e.productId === p.id || e.replacementId === p.id) && ids.includes(e.spaceId))} />}
    </>
  );
}
