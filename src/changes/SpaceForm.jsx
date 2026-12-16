import { useState } from "react";
import { useWorkspace } from "../app/WorkspaceContext.jsx";
import { levelName } from "../app/selectors.js";
import { hotelLevels, spaceTypes } from "../data/inventory.js";
import { Button, EditorDialog, Field, Select } from "../components/ui.jsx";

// A floor change is only possible while the space has no drawing attached.
export function SpaceForm({ space, close }) {
  const { hotelId, floor, filter, view, commit, openSpace } = useWorkspace();
  const [name, setName] = useState(space?.name || "");
  const [type, setType] = useState(space?.type || "Public space");
  const [level, setLevel] = useState(space?.floor ||
    (view === "list" && filter.floor !== "all" ? filter.floor : floor));
  const [mapLabel, setMapLabel] = useState(space?.mapLabel || "");
  const [notes, setNotes] = useState(space?.notes || "");
  const [error, setError] = useState("");
  const hotel = space?.hotelId || hotelId;
  const mapped = space && !space.unmapped;
  const title = space ? "Edit space" : "Add space";
  function submit(e) {
    e.preventDefault();
    const id = space?.id || hotel + "-local-" + crypto.randomUUID();
    try {
      commit({ action: space ? "space-edit" : "space-add", spaceIds: [id],
        hotelId: hotel, floor: level, name, type, mapLabel, notes }, { stay: true });
      close();
      if (!space) openSpace(id);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <EditorDialog className="pw-spec-dialog pw-space-dialog" title={title} close={close}>
      <form className="pw-form" onSubmit={submit} onChange={() => setError("")}>
        <div className="pw-sectionbar">
          <h2>{title}</h2>
          <Button quiet aria-label="Close" onClick={close}>×</Button>
        </div>
        <Field label="Space name">
          <input required autoFocus value={name} onChange={(e) => setName(e.target.value)}
            maxLength={80} placeholder="e.g. Reception corridor" />
        </Field>
        <div className="pw-form-grid">
          <Field label="Space type">
            <Select value={type} onChange={setType} label="Space type"
              options={[...new Set([...spaceTypes, type])].map((t) => [t, t])} />
          </Field>
          {mapped ? <Field label="Short map label (optional)">
            <input maxLength={24} value={mapLabel} placeholder="Automatic"
              onChange={(e) => setMapLabel(e.target.value)} />
          </Field> : <Field label="Floor">
            <Select value={level} onChange={setLevel} label="Floor"
              options={hotelLevels(hotel).map(({ id }) => [id, levelName(hotel, id)])} />
          </Field>}
        </div>
        <Field label="Space notes (optional)">
          <textarea maxLength={500} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Location, access or maintenance details" />
        </Field>
        <p className="pw-definition">{mapped ? levelName(hotel, level) + " · Linked to the floor plan"
          : "Included in the space list and totals. No floor plan outline yet."}</p>
        {error && <p className="pw-error" role="alert">{error}</p>}
        <div className="pw-actions">
          <Button primary type="submit" disabled={!name.trim()}>{space ? "Save changes" : "Add space"}</Button>
          <Button quiet onClick={close}>Cancel</Button>
        </div>
      </form>
    </EditorDialog>
  );
}
