import { useState } from "react";
import { SpaceForm } from "../changes/SpaceForm.jsx";
import {
  hotels,
  productById,
  spaceById,
  isActiveIssue,
  countObjects,
} from "../data/inventory.js";
import { Button, Table, Heading, Icon } from "../components/ui.jsx";
import {
  ProductRecord,
  QuantityEditor,
  InventoryActions,
  IssueCard,
  HistoryTable,
} from "../components/records.jsx";
import { levelName, dateLabel } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

// Each room owns its finish applications, even when products are shared.
export function SpaceDetail() {
  const { commit, data, labelSpace, openForm, openInteriorSheet, openProduct, route, setRoute, visit, showOnPlan } =
    useWorkspace();
  const [editing, setEditing] = useState(false);
  const s = spaceById(data, route.id),
    issues = data.issues.filter((i) => i.spaceId === s.id && isActiveIssue(i)),
    items = Object.entries(s.items).filter(([, n]) => n === null || n > 0),
    uncounted = items.filter(([, n]) => n === null).length,
    pendingFinishes = s.finishes.filter((f) => f.provisional).length,
    confirmedFinishes = s.finishes.length - pendingFinishes,
    counted = countObjects(s);
  return (
    <div className="pw-space-detail">
      <Heading
        title={s.name}
        subtitle={`${s.type} · ${levelName(s.hotelId, s.floor)} · ${hotels.find((h) => h.id === s.hotelId).name}${s.unmapped ? " · Off plan" : ""}`}
        actions={<>
          {!s.unmapped && <Button onClick={() => showOnPlan(s)}>Show on plan</Button>}
          <Button primary onClick={() => setEditing(true)}><Icon name="edit" /> Edit space</Button>
        </>}
      />
      {editing && <SpaceForm space={s} close={() => setEditing(false)} />}
      {s.notes && <p className="pw-space-notes">{s.notes}</p>}
      <div className="pw-room-header-meta">
        <div className="pw-room-counts">
          {"interiorSheet" in s ? (
            <>
              {counted > 0 && <span><b>{counted}</b> {counted === 1 ? "unit" : "units"} counted</span>}
              {uncounted > 0 && <span><b>{uncounted}</b> {uncounted === 1 ? "item" : "items"} to count</span>}
              {confirmedFinishes > 0 && <span><b>{confirmedFinishes}</b> confirmed {confirmedFinishes === 1 ? "finish" : "finishes"}</span>}
              {pendingFinishes > 0 && <span><b>{pendingFinishes}</b> {pendingFinishes === 1 ? "finish" : "finishes"} to review</span>}
            </>
          ) : (
            <>
              <span><b>{counted}</b> objects</span>
              <span><b>{s.finishes.length}</b> applied finishes</span>
            </>
          )}
          <span className={issues.length ? "has-issues" : ""}><b>{issues.length}</b> outstanding {issues.length === 1 ? "issue" : "issues"}</span>
        </div>
        <details className="pw-room-details">
          <summary>Space details</summary>
          <div className="pw-room-details-content">
            <p>{s.verified ? `Verified ${dateLabel(s.verified)}` : "Inventory not yet verified"}</p>
            {s.sourceDrawing && <>
              <p>
                <strong>{s.sourceCode ? `Drawing space ${s.sourceCode}` : "Drawing-based space"}</strong>
                {s.sourceArea != null && ` · Drawing area ${s.sourceArea.toLocaleString("en-GB")} m²`}
                {` · ${s.sourceDrawing}`}
              </p>
              {s.sourceNote && <p>{s.sourceNote}</p>}
            </>}
            {s.interiorSheet && <Button link onClick={() => openInteriorSheet(s.interiorSheet)}>View source list</Button>}
          </div>
        </details>
      </div>
      <div className="pw-tabs">
        <Button
          aria-pressed={route.tab !== "history"}
          onClick={() =>
            setRoute((r) => ({
              ...r,
              tab: "contents",
            }))
          }
        >
          Contents & finishes
        </Button>
        <Button
          aria-pressed={route.tab === "history"}
          onClick={() =>
            setRoute((r) => ({
              ...r,
              tab: "history",
            }))
          }
        >
          Space history
        </Button>
      </div>
      {route.tab === "history" ? (
        <HistoryTable rows={data.history.filter((e) => e.spaceId === s.id)} />
      ) : (
        <div className="pw-room-layout">
          <section className="pw-room-panel pw-room-contents">
            <div className="pw-sectionbar">
              <h2>Current contents</h2>
              <Button onClick={() => openForm("add", { spaceIds: [s.id] })}>Add item</Button>
            </div>
            {items.length > 0 ? <Table
              label={`${labelSpace(s)} contents`}
              head={[
                "Item",
                {
                  label: "Qty",
                  className: "num",
                },
                { label: "Update", className: "action-col" },
              ]}
            >
              {items.map(([id]) => (
                <tr key={id}>
                  <td>
                    <ProductRecord id={id} space={s} onOpen={openProduct} />
                  </td>
                  <td className="num"><QuantityEditor productId={id} space={s} /></td>
                  <td className="action-col">
                    <InventoryActions productId={id} spaceIds={[s.id]} />
                  </td>
                </tr>
              ))}
            </Table> : <p className="pw-definition">No items recorded yet.</p>}
          </section>
          <section className="pw-room-panel pw-room-finishes">
            <div className="pw-sectionbar">
              <h2>Paint & finishes</h2>
              <Button onClick={() => visit({ page: "finish", spaceId: s.id })}>
                Add paint / finish
              </Button>
            </div>
            {!s.finishes.length && (
              <p className="pw-definition">No surfaces recorded yet.</p>
            )}
            {s.finishes.map((finish) => {
              const p = productById(finish.productId);
              return (
                <div className="pw-surface" key={finish.id}>
                  <div className="pw-surface-heading">
                    <h3>{finish.surface}</h3>
                    <Button
                      link
                      aria-label={`${finish.provisional ? "Review" : "Edit"} ${finish.surface.toLowerCase()}`}
                      onClick={() =>
                        visit({
                          page: "finish",
                          spaceId: s.id,
                          finishId: finish.id,
                        })
                      }
                    >
                      {finish.provisional ? "Review" : "Edit"}
                    </Button>
                  </div>
                  <ProductRecord id={p.id} onOpen={openProduct} />
                  <div className="pw-surface-meta">
                    <span>
                      {p.finish && p.finish !== p.colour && p.finish + " · "}
                      {finish.provisional ? "To confirm" : finish.area === null
                        ? "Area not recorded"
                        : finish.area + " m²"}
                    </span>
                    {finish.provisional ? (
                      <Button link aria-label={`Not here · ${finish.surface}`}
                        onClick={() => commit({ action: "dismiss", productId: p.id,
                          spaceIds: [s.id], finishId: finish.id })}>
                        Not here
                      </Button>
                    ) : <Button
                      link
                      aria-label={`Report issue with ${finish.surface.toLowerCase()}`}
                      onClick={() =>
                        openForm("report", {
                          productId: p.id,
                          spaceIds: [s.id],
                        })
                      }
                    >
                      Report issue
                    </Button>}
                  </div>
                </div>
              );
            })}
          </section>
          <section className="pw-room-panel pw-room-issues">
            <div className="pw-sectionbar">
              <h2>Outstanding issues</h2>
              <span className="pw-muted">{issues.length} {issues.length === 1 ? "issue" : "issues"}</span>
            </div>
            <div className="pw-room-issue-list">
              {issues.length ? (
                issues.map((issue) => (
                  <IssueCard key={issue.id} issue={issue} />
                ))
              ) : (
                <p className="pw-definition">No issues reported.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
