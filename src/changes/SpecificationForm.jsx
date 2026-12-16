import { useState } from "react";
import { productsForHotel, suppliers } from "../data/inventory.js";
import { Button, EditorDialog, Field, Select } from "../components/ui.jsx";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

const normalise = (value) => (value || "").trim().replace(/\s+/g, " ").toLowerCase();
const details = [["code", "Reference"], ["dimensions", "Dimensions"], ["colour", "Colour"], ["finish", "Finish"]];

// Start with the failed search as a name. The private file covers Amsterdam only.
export function useNewSpecification(hotelId, kind, onSelect) {
  const [name, setName] = useState(null);
  const allowed = hotelId !== "all";
  return {
    start: allowed ? setName : null,
    dialog: allowed && name !== null && <SpecificationForm kind={kind} hotelId={hotelId}
      initialName={name} onSelect={onSelect} close={() => setName(null)} />,
  };
}

// Keep the room form mounted behind the dialog so quantities, notes and photos survive.
export function SpecificationForm({ product, hotelId, kind, initialName = "", onSelect, close }) {
  const { createProduct, updateProduct, filter, review, setNotice } = useWorkspace();
  const [draft, setDraft] = useState(() => {
    if (product) return product;
    const category = !kind && filter.category !== "all" ? filter.category || "" : "";
    const matches = category ? productsForHotel(hotelId).filter((p) => p.category === category) : [];
    const finish = filter.kind === "finish" || (matches.length > 0 && matches.every((p) => p.kind === "finish"));
    return { name: initialName, hotelId, supplierId: "", kind: kind || (finish ? "finish" : "object"), category };
  });
  const [newSupplier, setNewSupplier] = useState("");
  const [error, setError] = useState("");
  const set = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setError("");
  };
  const finish = draft.kind === "finish";
  const title = product ? "Edit specification" : finish ? "New paint / finish" : "New item";
  const choices = productsForHotel(draft.hotelId).filter((p) => p.kind === draft.kind);
  const categories = [...new Set(choices.map((p) => p.category).filter(Boolean))].sort();
  const fallbackCategory = finish ? "Paint & finishes" : "Other";
  const available = review && draft.hotelId === "ams" ? review.pack.suppliers :
    suppliers.filter((s) => !s.hotelId || s.hotelId === draft.hotelId);
  const addingSupplier = draft.supplierId === "new";
  const supplierName = addingSupplier ? newSupplier.trim() : "";
  const existingSupplier = supplierName && available.find((s) => normalise(s.name) === normalise(supplierName));
  // A different reference, colour or size can distinguish two models with the same name.
  const duplicate = !product && draft.name.trim() && choices.find((p) =>
    normalise(p.name) === normalise(draft.name) &&
    details.every(([key]) => !normalise(draft[key]) || normalise(draft[key]) === normalise(p[key])));
  const incomplete = !draft.name.trim() || Boolean(duplicate) || (addingSupplier && !supplierName);


  function choose(id) {
    close();
    onSelect(id);
  }
  function save(e) {
    e.preventDefault();
    if (incomplete) return;
    const category = draft.category?.trim() || fallbackCategory;
    const fields = {
      ...draft, name: draft.name.trim(),
      category: categories.find((c) => normalise(c) === normalise(category)) || category,
      supplierId: addingSupplier ? existingSupplier?.id || "" : draft.supplierId,
    };
    const supplier = existingSupplier ? "" : supplierName;
    try {
      if (product) {
        updateProduct(fields, supplier);
        setNotice("Specification updated.");
        close();
      } else {
        choose(createProduct(fields, supplier).id);
      }
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <EditorDialog className="pw-spec-dialog" title={title} close={close}>
      <form className="pw-form" onSubmit={save}>
        <div className="pw-sectionbar">
          <h2>{title}</h2>
          {!product && !kind && <div className="pw-view-switch" role="group" aria-label="Item type">
            {[["object", "Object"], ["finish", "Paint / finish"]].map(([value, label]) =>
              <Button key={value} aria-pressed={draft.kind === value} onClick={() => {
                if (draft.kind !== value) setDraft({ ...draft, kind: value, category: "" });
              }}>{label}</Button>)}
          </div>}
        </div>
        {product && <p className="pw-muted">Changes apply to every space using this specification.</p>}
        <div className="pw-form-grid">
          <Field label="Name">
            <input aria-label="Name" value={draft.name} required
              onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Category">
            <input list="pw-categories" placeholder={fallbackCategory} value={draft.category || ""}
              onChange={(e) => set("category", e.target.value)} />
            <datalist id="pw-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          {details.map(([key, label]) =>
            <Field key={key} label={label}>
              <input aria-label={label} value={draft[key] || ""} onChange={(e) => set(key, e.target.value)} />
            </Field>)}
          <Field label="Supplier">
            <Select label="Supplier" value={draft.supplierId || ""} onChange={(id) => set("supplierId", id)}
              options={[["", "Not recorded"], ["new", "Add new supplier…"],
                ...available.map((s) => [s.id, s.name]).sort((a, b) => a[1].localeCompare(b[1], "en"))]} />
          </Field>
          {addingSupplier && <Field label="Supplier name">
            <input value={newSupplier} required onChange={(e) => setNewSupplier(e.target.value)} />
          </Field>}
        </div>
        <Field label="Description">
          <textarea aria-label="Description" value={draft.description || ""}
            onChange={(e) => set("description", e.target.value)} />
        </Field>
        {duplicate && <div className="pw-form-preview" role="status">
          <p>Already in the catalogue · {[duplicate.name, duplicate.code, duplicate.colour, duplicate.dimensions, duplicate.finish].filter(Boolean).join(" · ")}</p>
          <Button link onClick={() => choose(duplicate.id)}>{kind ? "Use existing" : "View existing"}</Button>
          <p>For a different model, add a reference, size, colour or finish.</p>
        </div>}
        {error && <div className="pw-error" role="alert">{error}</div>}
        <div className="pw-actions">
          <Button type="submit" primary disabled={incomplete}>
            {product ? "Save specification" : kind ? "Create and select" : "Add to catalogue"}
          </Button>
          <Button onClick={close}>Cancel</Button>
        </div>
      </form>
    </EditorDialog>
  );
}
