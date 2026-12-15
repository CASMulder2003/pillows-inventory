import { useState } from "react";
import { productsForHotel, productById, spaceById } from "../data/inventory.js";
import { ProductPicker } from "../components/records.jsx";
import { Button, Field, Heading } from "../components/ui.jsx";
import { PhotoEditor } from "../media/Media.jsx";
import { levelName } from "../app/selectors.js";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

// Add or edit one applied surface; an unknown area stays null.
export function FinishForm() {
  const { back, commit, data, route } = useWorkspace();
  const space = spaceById(data, route.spaceId),
    finish = space.finishes.find((f) => f.id === route.finishId),
    adding = !route.finishId,
    choices = productsForHotel(space.hotelId).filter((p) => p.kind === "finish");
  const [productId, setProduct] = useState(finish?.productId || ("interiorSheet" in space ? "" : choices[0]?.id)),
    [surface, setSurface] = useState(finish?.surface || ""),
    [area, setArea] = useState(finish?.area ?? ""),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [photoIds, setPhotoIds] = useState([]),
    [photoBusy, setPhotoBusy] = useState(false);
  const old = finish && productById(finish.productId),
    chosen = productById(productId);
  function save() {
    try {
      commit({
        action: adding ? "finish-add" : "finish",
        spaceIds: [space.id],
        finishId: finish?.id,
        surface,
        productId,
        area: area === "" ? null : Number(area),
        note,
        photoIds,
      });
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      {
        <Heading
          title={adding ? "Add paint / finish" : `${finish.provisional ? "Review" : "Edit"} ${finish.surface.toLowerCase()}`}
          subtitle={`${space.name} · ${levelName(space.hotelId, space.floor)}`}
        />
      }
      <form className="pw-form" onSubmit={(e) => { e.preventDefault(); if (!photoBusy) save(); }}>
        {adding && (
          <Field label="Surface">
            <input
              aria-label="Surface name"
              value={surface}
              onChange={(e) => setSurface(e.target.value)}
              placeholder="For example, main walls, ceiling or door frames"
              maxLength="80"
              required
            />
          </Field>
        )}
        <ProductPicker title="Paint / finish specification" label="Applied paint"
          choices={choices} value={productId} onChange={setProduct} />
        <Field label="Recorded surface area (m², optional)">
          <input
            aria-label="Surface area"
            type="number"
            min="0"
            step="0.1"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </Field>
        <Field label="Note (optional)">
          <textarea
            aria-label="Finish note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example, corrected the colour reference after checking the room."
            maxLength="240"
          />
        </Field>
        <PhotoEditor
          ids={photoIds}
          onChange={setPhotoIds}
          onBusy={setPhotoBusy}
        />
        <div className="pw-form-preview">
          <h3>
            {space.name}{surface.trim() ? ` · ${surface.trim()}` : ""}
          </h3>
          <p>
            {old && old.id !== productId ? `${old.name} → ` : ""}{[chosen?.name, chosen?.colour].filter(Boolean).join(" · ") || "Choose a finish."}
          </p>
          <p>{area === "" ? "Area not recorded" : `${area} m²`}</p>
          <small>
            {adding
              ? "Adds this surface to the space. Existing surfaces stay unchanged."
              : finish.provisional
                ? "Confirms the selected finish for this surface. Leave the area blank if it is unknown."
                : "Updates this surface only. The previous specification stays in history."}
          </small>
        </div>
        {error && (
          <div className="pw-error" role="alert">
            {error}
          </div>
        )}
        <div className="pw-actions">
          <Button primary type="submit" disabled={photoBusy}>
            {adding ? "Add finish" : finish.provisional ? "Confirm finish" : "Save finish"}
          </Button>
          <Button onClick={back}>Cancel</Button>
        </div>
      </form>
    </>
  );
}
