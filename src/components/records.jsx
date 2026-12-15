import { useState } from "react";
import { productById, spaceById } from "../data/inventory.js";
import { Menu } from "./Menu.jsx";
import { Button, Field, Table, Empty, Status } from "../components/ui.jsx";
import { PhotoGallery, ProductThumb } from "../media/Media.jsx";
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
// Retain the native mobile picker. Filtering never silently changes the selected model.
export function ProductPicker({ choices, title, label, value, onChange, originalId }) {
  const [query, setQuery] = useState("");
  const matches = query ? choices.filter((p) => productMatches(p, query)) : choices;
  const selected = matches.some((p) => p.id === value);
  return (
    <>
      {choices.length > 12 && (
        <Field label={`Search ${title.toLowerCase()}`}>
          <input type="search" value={query} placeholder="Name, reference, colour or supplier"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
        </Field>
      )}
      <Field label={title}>
        <select aria-label={label} required value={selected ? value : ""}
          onChange={(e) => { onChange(e.target.value); setQuery(""); }}>
          {!selected && <option value="" disabled>{matches.length ? "Choose a specification" : "No matches"}</option>}
          {matches.map((p) => (
            <option key={p.id} value={p.id}>
              {[p.id === originalId && "Same model", p.name, p.code,
                p.kind === "finish" && p.colour, p.kind === "finish" && p.finish,
              ].filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
      </Field>
    </>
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
            <Button link onClick={() => openProduct(e.productId)}>
              {itemName(productById(e.productId), spaceById(data, e.spaceId))}
            </Button>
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
              {e.note || (e.surface ? "Specification updated" : "")}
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

// Every inventory row uses the same actions and opens a review form before saving.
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
