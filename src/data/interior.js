// The same reader handles locally opened files and a decrypted review.
// Never import plaintext schedules or photographs into the public bundle.
export let interior = null;
export function setInterior(value) { interior = value; }

const marker = '<script id="interior-data" type="application/json">';
// Portable copies and encrypted device drafts must restore exactly the same inventory.
export function reviewJSON(pack, changes, photos, productPhotos) {
  const products = pack.products.map((p) => ({ ...p, photoIds: productPhotos[p.id] || [] }));
  const ids = new Set([...products, ...changes].flatMap((record) => record.photoIds || []));
  return JSON.stringify({ ...pack, products, changes,
    photos: Object.fromEntries([...ids].map((id) => [id, photos[id]])),
  }).replaceAll("<", "\\u003c");
}
export function readInterior(text) {
  // Read only the JSON block from a portable copy. Never run imported HTML.
  const start = text.indexOf(marker);
  const json = start < 0 ? text : text.slice(start + marker.length, text.indexOf("</script>", start));
  const pack = JSON.parse(json);
  const check = (ok) => { if (!ok) throw new Error("Invalid inventory file."); };
  const validId = (id) => typeof id === "string" && /^ams-[a-zA-Z0-9_-]+$/.test(id);
  const fields = (item, keys) => keys.every((key) => item[key] == null || typeof item[key] === "string");
  check(pack.format === "pillows-amsterdam-1" && pack.products.length && Array.isArray(pack.suppliers));
  const supplierIds = new Set(pack.suppliers.map((s) => s.id));
  const ids = new Set(pack.products.map((p) => p.id));
  check(ids.size === pack.products.length && supplierIds.size === pack.suppliers.length);
  for (const supplier of pack.suppliers) {
    check(validId(supplier.id) && supplier.name &&
      fields(supplier, ["name", "website", "contact", "email", "phone", "orderNote"]));
    supplier.hotelId = "ams";
  }
  for (const [id, photo] of Object.entries(pack.photos)) {
    check(id === photo.id && typeof photo.name === "string" &&
      /^data:image\/(?:png|jpe?g|webp|gif);base64,/.test(photo.src));
  }
  for (const p of pack.products) {
    check(validId(p.id) && ["object", "finish"].includes(p.kind) && p.name &&
      (p.sources.length || p.id.startsWith("ams-local-")) &&
      fields(p, ["name", "code", "description", "category", "dimensions", "finish", "colour", "surface", "website"]) &&
      (p.supplierId === "" || supplierIds.has(p.supplierId)) && p.photoIds.every((id) => Object.hasOwn(pack.photos, id)) &&
      p.sources.every((s) => typeof s.sheet === "string" && Number.isInteger(s.row) && fields(s, ["code", "surface"])) &&
      p.components.every((part) => supplierIds.has(part.supplierId) && (!part.row || Number.isInteger(part.row)) &&
        fields(part, ["name", "description", "dimensions", "colour", "finish"])));
    p.hotelId = "ams";
  }
  for (const [id, entry] of Object.entries(pack.placements)) {
    check(validId(id) && typeof entry.sheet === "string" && ["pilot", "matched", "review", "pending"].includes(entry.status) &&
      entry.products.every((productId) => ids.has(productId)));
    check(Object.entries(entry.itemLabels || {}).every(([productId, label]) =>
      entry.products.includes(productId) && typeof label === "string" && label.trim()));
  }
  check(Array.isArray(pack.changes) && pack.changes.length < 10000);
  for (const change of pack.changes) {
    check(fields(change, ["action", "productId", "reason", "note", "issueId", "replacementId", "finishId", "surface"]) &&
      (change.photoIds || []).every((id) => Object.hasOwn(pack.photos, id)));
  }
  return pack;
}

// A listed object has no quantity until someone counts it. A finish is a
// suggested application until a reviewer saves it against a specific surface.
export function populateSpaces(spaces, pack) {
  const byId = new Map(spaces.map((s) => [s.id, s]));
  for (const s of spaces) {
    s.items = {};
    s.finishes = [];
    s.inventoryStatus = "pending";
    s.interiorSheet = "";
    s.itemLabels = {};
  }
  const catalogue = new Map(pack.products.map((p) => [p.id, p]));
  for (const [id, entry] of Object.entries(pack.placements)) {
    const s = byId.get(id);
    if (!s) throw new Error("The inventory references an unknown Amsterdam space.");
    s.inventoryStatus = entry.status;
    s.interiorSheet = entry.sheet;
    // A single specification can have a different role in each room.
    s.itemLabels = entry.itemLabels || {};
    for (const productId of new Set(entry.products)) {
      const p = catalogue.get(productId);
      if (p.kind === "object") s.items[p.id] = null;
      else {
        const source = p.sources.find((source) => source.sheet === entry.sheet);
        s.finishes.push({ id: "surface-" + p.id, surface: source?.surface || p.surface || p.name,
          productId: p.id, area: null, provisional: true });
      }
    }
  }
}
