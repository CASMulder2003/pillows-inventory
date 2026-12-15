import { useRef, useState } from "react";
import { useWorkspace } from "../app/WorkspaceContext.jsx";
import { reviewKey, decryptReview } from "../data/reviewKey.js";
import sealedReview from "../data/amsterdam.bin?url";
import { HotelPlanThumbnail } from "../pages/Overview.jsx";
import { Button, Field } from "./ui.jsx";

export function ReviewAccess({ onDemo }) {
  const { hotelSpaces, openFile } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const file = useRef(null);

  async function unlock(code) {
    if (busy) return;
    setBusy(true);
    setError("");
    let message = "Check your Amsterdam access code and try again.";
    try {
      const key = await reviewKey(code);
      message = "The inventory could not be downloaded. Check your connection and try again.";
      // Only fetch the sealed file. The code is used locally and never sent with the request.
      const response = await fetch(sealedReview);
      if (!response.ok) throw new Error();
      const bytes = new Uint8Array(await response.arrayBuffer());
      message = "This code could not open the inventory. Check that you have the latest code.";
      const json = await decryptReview(bytes, key);
      input.current.value = "";
      message = "The inventory file could not be read. Please contact the catalogue administrator.";
      openFile(json);
    } catch {
      setError(message);
      setBusy(false);
      input.current.focus();
    }
  }
  async function useFile(e) {
    const selected = e.target.files[0];
    e.target.value = "";
    if (!selected) return;
    if (selected.size > 256) return setError("Choose the small text file containing your access code.");
    try {
      await unlock(await selected.text());
    } catch {
      setError("The code file could not be read. Paste the code instead.");
    }
  }
  return (
    <main className="pw-access">
      <div className="pw-access-panel">
        <div className="pw-access-plan">
          <div className="pw-brand">PILLOWS<small>PROPERTY CATALOGUE</small></div>
          <HotelPlanThumbnail hotelId="ams" spaces={hotelSpaces} />
          <span>Amsterdam · Ground floor</span>
        </div>
        <form autoComplete="off" onSubmit={(e) => { e.preventDefault(); unlock(input.current.value); }}>
          <div>
            <p className="pw-access-city">Amsterdam</p>
            <h1>Maurits at the Park</h1>
          </div>
          <Field label="Inventory access code">
            <input ref={input} type="password" autoComplete="off" readOnly={busy}
              placeholder="Paste your code" required maxLength={96} />
          </Field>
          {error && <p role="alert" className="pw-error">{error}</p>}
          <Button primary type="submit" disabled={busy}>{busy ? "Opening inventory…" : "Open inventory"}</Button>
          <input hidden ref={file} type="file" accept=".txt" onChange={useFile} aria-label="Access code file" />
          <Button onClick={() => file.current.click()} disabled={busy}>Use a code file</Button>
          <Button className="pw-access-demo" link onClick={onDemo} disabled={busy}>Explore the demo with sample data →</Button>
        </form>
      </div>
    </main>
  );
}
