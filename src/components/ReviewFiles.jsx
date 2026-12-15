import { useRef, useState } from "react";
import { useWorkspace } from "../app/WorkspaceContext.jsx";
import { useMedia } from "../media/Media.jsx";
import { Button } from "./ui.jsx";
import { hotelDate } from "../data/inventory.js";

// Keep the catalogue portable during the pilot. Only Amsterdam records and
// their referenced images are carried forward. No file is sent to a server.
export function ReviewFiles({ compact = false }) {
  const { review, changes, openFile, hasEdits, markExported } = useWorkspace();
  const { photos, productPhotos } = useMedia();
  const [message, setMessage] = useState("");
  const picker = useRef(null);
  async function open(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error();
      if (hasEdits() && !window.confirm("Open a different review and discard your unsaved changes?")) return;
      openFile(await file.text());
    } catch {
      setMessage("This file could not be opened. Choose an Amsterdam review file (.html or .json).");
    }
  }
  function save() {
    const products = review.pack.products.map((p) => ({ ...p, photoIds: productPhotos[p.id] || [] }));
    const ids = new Set([...products, ...changes].flatMap((record) => record.photoIds || []));
    const json = JSON.stringify({ ...review.pack, products, changes,
      photos: Object.fromEntries([...ids].map((id) => [id, photos[id]])),
    }).replaceAll("<", "\\u003c");
    // The standalone file can reproduce itself. The hosted app saves only data.
    const client = document.getElementById("review-client");
    const content = client
      ? '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Amsterdam · Interior review</title>' +
        (document.querySelector('link[rel="icon"]')?.outerHTML || "") +
        document.getElementById("review-style").outerHTML +
        '</head><body><div id="root"></div><script id="interior-data" type="application/json">' +
        json + '</script>' + client.outerHTML + '</body></html>'
      : json;
    const link = document.createElement("a");
    const blob = new Blob([content], { type: client ? "text/html" : "application/json" });
    if (blob.size > 100 * 1024 * 1024) {
      setMessage("This copy exceeds 100 MB. Remove some large photos and try again.");
      return;
    }
    link.href = URL.createObjectURL(blob);
    link.download = "Amsterdam-interior-" + hotelDate() + (client ? ".html" : ".json");
    link.click();
    markExported();
    setMessage("");
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return (
    <div className="pw-actions">
      {review && <Button onClick={save}>Save a copy</Button>}
      {!compact && <>
        <input ref={picker} hidden type="file" accept=".json,.html" aria-label="Amsterdam inventory file" onChange={open} />
        <Button onClick={() => picker.current.click()}>Open inventory file</Button>
      </>}
      {message && <small role="alert">{message}</small>}
    </div>
  );
}
