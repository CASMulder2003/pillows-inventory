import { useId, useRef, useState } from "react";
import { productById, spaceById, suppliers } from "../data/inventory.js";
import { Menu } from "./Menu.jsx";
import { Button, EditorDialog, Table, Empty, Status } from "../components/ui.jsx";
import { PhotoGallery, ProductThumb, useMedia } from "../media/Media.jsx";
import { dateLabel, itemName, productMatches } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

// Shared record displays keep item names, issue actions and history consistent across screens.
export function ProductRecord({ id, onOpen, subtitle = true, space }) {
  const p = productById(id), name = itemName(p, space);
  return (
    <div className="pw-record">
      <ProductThumb product={p} name={name} />
      <div>
        <Button link onClick={() => onOpen(id)}>
          {name}
        </Button>
        {subtitle && (
          <small>
            {[p.code, p.kind === "finish" ? p.colour || p.finish : p.category,
              p.kind === "object" && p.colour?.length <= 36 && p.colour,
            ].filter(Boolean).join(" · ")}
          </small>
        )}
      </div>
    </div>
  );
}
// Only a chosen catalogue record can be submitted. Search text is never an item ID.
export function ProductPicker({ choices, title, label, value, onChange, originalId, onCreate, createLabel }) {
  const { photos, productPhotos } = useMedia();
  const id = useId(), list = useRef(null);
  const [query, setQuery] = useState(""), [active, setActive] = useState(-1);
  const [previous, setPrevious] = useState("");
  const selected = choices.find((p) => p.id === value);
  const matches = query && !selected ? choices.filter((p) => productMatches(p, query)) : choices;

  function search(text) {
    setQuery(text);
    setActive(text.trim() ? 0 : -1);
  }
  function choose(productId) {
    setPrevious(productId);
    onChange(productId);
  }
  function keyDown(e) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (query) search("");
      else if (previous) onChange(previous);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (matches[active]) choose(matches[active].id);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(matches.length - 1, Math.max(0, active + (e.key === "ArrowDown" ? 1 : -1)));
      setActive(next);
      list.current.children[next]?.scrollIntoView({ block: "nearest" });
    }
  }
  function summary(p) {
    const photo = photos[productPhotos[p.id]?.[0]];
    const supplier = suppliers.find((s) => s.id === p.supplierId);
    return <>
      {photo ? <span className="pw-thumb"><img alt="" src={photo.src} loading="lazy" /></span>
        : <span aria-hidden="true" className={"pw-thumb " + p.id} />}
      <span className="pw-pick-name">
        <strong>{p.id === originalId && "Same model · "}{p.name}</strong>
        <small>{[p.code, supplier?.name, p.colour, p.kind === "finish" && p.finish].filter(Boolean).join(" · ")}</small>
      </span>
    </>;
  }
  return (
    <div className="pw-picker field">
      <div className="pw-pick-title">
        <label htmlFor={id}>{title}</label>
        {onCreate && <Button link onClick={() => onCreate(selected ? "" : query.trim())}>{createLabel}</Button>}
      </div>
      {selected ? (
        <button id={id} type="button" autoFocus={!!previous} className="pw-pick-row" onClick={() => {
          setPrevious(value);
          search("");
          onChange("");
        }}>
          {summary(selected)}<strong>Change</strong>
        </button>
      ) : (
        <>
          <input id={id} type="search" autoComplete="off" autoFocus={!!previous}
            role="combobox" aria-expanded="true" aria-autocomplete="list" aria-label={label}
            aria-controls={id + "-items"} aria-activedescendant={matches[active] && id + "-" + active}
            required ref={(input) => { input?.setCustomValidity("Choose a result from the catalogue."); }}
            placeholder="Name, reference, colour or supplier" value={query}
            onChange={(e) => search(e.target.value)} onKeyDown={keyDown} />
          <div className="pw-pick-list" ref={list} key={query} role="listbox" id={id + "-items"} aria-label={title}>
            {matches.map((p, index) => (
              <button type="button" key={p.id} className="pw-pick-row" id={id + "-" + index}
                role="option" aria-selected={index === active} tabIndex={-1}
                onClick={() => choose(p.id)}>
                {summary(p)}
              </button>
            ))}
          </div>
          {!matches.length && <small role="status">{choices.length
            ? "No matches. Try a shorter name or the reference."
            : "No specifications in this catalogue yet."}</small>}
        </>
      )}
    </div>
  );
}

export function IssueCard({ issue: i }) {
  const { data, labelSpace, openForm, openProduct, openSpace } = useWorkspace();
  const s = spaceById(data, i.spaceId);
  return (
    <div className="pw-issue-row" key={i.id}>
      <div className="pw-rowtitle">
        <Button link onClick={() => openProduct(i.productId)}>
          {itemName(productById(i.productId), s)}
        </Button>
        <Status value={i.status} />
      </div>
      <p>
        <Button link onClick={() => openSpace(s.id)}>
          {labelSpace(s)}
        </Button>{" "}
        · {i.qty ? `${i.qty} affected · ` : ""}
        {i.reason}
      </p>
      <p>{i.note}</p>
      <PhotoGallery ids={i.photoIds} />
      <div className="pw-actions">
        <Button
          onClick={() =>
            openForm("resolve", {
              issueId: i.id,
            })
          }
        >
          Resolve issue
        </Button>
        {i.status === "Open" && (
          <Button
            quiet
            onClick={() =>
              openForm("ordered", {
                issueId: i.id,
              })
            }
          >
            Mark ordered
          </Button>
        )}
      </div>
    </div>
  );
}
export function HistoryTable({ rows }) {
  const { data, labelSpace, openProduct, openSpace } = useWorkspace();
  return rows.length ? (
    <Table
      label="Change history"
      head={[
        "Date",
        "Change",
        "Space",
        {
          label: "Reason / recorded by",
          className: "optional",
        },
      ]}
    >
      {rows.map((e) => (
        <tr key={e.id}>
          <td>{dateLabel(e.date)}</td>
          <td>
            {e.type} {e.qty ? `${e.qty} × ` : ""}
            {e.productId && <Button link onClick={() => openProduct(e.productId)}>
              {itemName(productById(e.productId), spaceById(data, e.spaceId))}
            </Button>}
            {e.replacementId && e.replacementId !== e.productId && (
              <small className="pw-muted">
                {" "}
                → {productById(e.replacementId).name}
              </small>
            )}
            <small
              style={{
                display: "block",
              }}
            >
              {e.surface && `${e.surface} · `}
              {e.note}
            </small>
            <PhotoGallery ids={e.photoIds} />
          </td>
          <td>
            <Button link onClick={() => openSpace(e.spaceId)}>
              {labelSpace(e.spaceId)}
            </Button>
          </td>
          <td className="optional">
            {e.reason}
            <small
              style={{
                display: "block",
              }}
            >
              {e.actor}
            </small>
          </td>
        </tr>
      ))}
    </Table>
  ) : (
    <Empty
      title="No history yet"
      text="Changes to this record will appear here."
    />
  );
}
export function ScopeSummary() {
  const { data, scopeIds, setFilters, setScopeIds, wholeScope } =
    useWorkspace();
  return scopeIds.length ? (
    <div className="pw-scope-line">
      <strong>
        {scopeIds.length} selected spaces ·{" "}
        {scopeIds
          .slice(0, 3)
          .map((id) => spaceById(data, id)?.name)
          .join(", ") +
          (scopeIds.length > 3 ? ` + ${scopeIds.length - 3} more` : "")}
      </strong>
      <Button
        onClick={() => {
          setScopeIds([]);
          setFilters((x) => ({
            ...x,
            catalogue: {
              ...x.catalogue,
              floor: "all",
            },
          }));
        }}
      >
        Show {wholeScope.toLowerCase()}
      </Button>
    </div>
  ) : null;
}

// Staff enter a total. History records just the difference from the previous count.
export function QuantityEditor({ productId, space }) {
  const { commit } = useWorkspace();
  const current = space.items[productId], name = itemName(productById(productId), space);
  const input = useRef(null);
  const [editing, setEditing] = useState(false), [error, setError] = useState("");

  function close() {
    setEditing(false);
    setError("");
  }

  function save(e) {
    e.preventDefault();
    const text = input.current.value.trim(), total = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(total) || total < 1) {
      setError(text && total === 0
        ? current === null ? "Choose Not here under Review if this item is missing." : "Choose Remove units under Update to remove the last unit."
        : "Enter a whole number of at least one.");
      input.current.select();
      return;
    }
    const difference = total - (current ?? 0);
    try {
      if (difference) commit({
        action: difference > 0 ? "add" : "remove", productId, spaceIds: [space.id],
        qty: Math.abs(difference), reason: "Stock count",
      }, { stay: true });
      close();
    } catch (err) {
      setError(err.message);
    }
  }

  return <>
    <button type="button" className="pw-count" aria-haspopup="dialog"
      aria-label={`Edit quantity for ${name}, ${current ?? "to count"}`}
      onClick={() => setEditing(true)}>
      {current ?? "To count"}
    </button>
    {editing && (
        <EditorDialog className="pw-count-editor" title={name} close={close}>
        <form onSubmit={save} noValidate>
            <h2>{name}</h2>
          <label className="field">
            <span>Total units in {space.name}</span>
            <input ref={input} type="text" inputMode="numeric" autoComplete="off" defaultValue={current ?? ""}
              required aria-invalid={!!error} onChange={() => setError("")} />
          </label>
          {error && <p className="pw-error" role="alert">{error}</p>}
          <div>
              <Button onClick={close}>Cancel</Button>
            <Button type="submit" primary>Save quantity</Button>
          </div>
        </form>
        </EditorDialog>
    )}
  </>;
}

// Every inventory row uses the same menu for reports and other changes.
export function InventoryActions({ productId, spaceIds }) {
  const { data, openForm, commit } = useWorkspace();
  const space = spaceIds.length === 1 && spaceById(data, spaceIds[0]);
  const product = productById(productId), name = itemName(product, space);
  if (space && space.items[productId] === null) {
    return <Menu label={`Review ${name}`} trigger="Review" className="pw-inventory-menu"
      items={[
        { id: "count", label: "Record quantity", description: "Confirm how many are in this space",
          onSelect: () => openForm("add", { productId, spaceIds }) },
        { id: "dismiss", label: "Not here", description: "Remove this suggestion from this space",
          onSelect: () => commit({ action: "dismiss", productId, spaceIds }) },
      ]} />;
  }
  const actions = [
    ["report", "Report an issue", "Record damage or a fault"],
    ...(product.kind === "object" ? [
      ["replace", "Record replacement", "Replace with the same or a different model"],
      ["add", "Add units", "Increase the installed quantity"],
      ["remove", "Remove units", "Reduce the installed quantity"],
    ] : []),
  ];
  return <Menu label={`Update ${name}`} trigger="Update" className="pw-inventory-menu"
    items={actions.map(([id, label, description]) => ({ id, label, description,
      danger: id === "remove", onSelect: () => openForm(id, { productId, spaceIds }),
    }))} />;
}
