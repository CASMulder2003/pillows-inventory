// Shared inventory rules. React components call these functions; no browser state lives here.
import { products, productsForHotel, loadCatalogue, sampleCatalogue, createInitialData, hotels, hotelLevels, DEMO_DATE } from "./fixtures.js";
import { interior, readInterior } from "./interior.js";

// Keep one public model import for screens, while separating sample data from rules.
export {
  hotels,
  hotelLevels,
  suppliers,
  products,
  productsForHotel,
  createInitialData,
} from "./fixtures.js";

export const productById = (id) => products.find((p) => p.id === id);
// Rebuild edits through the same inventory rules. A failed import must leave
// the open catalogue intact, including its product and supplier lookups.
export function openInterior(text) {
  const previous = interior, examples = sampleCatalogue();
  const pack = readInterior(text);
  try {
    loadCatalogue(pack);
    const data = pack.changes.reduce((data, change) => {
      if (!change.date?.match(/^\d{4}-\d{2}-\d{2}$/) ||
        !change.spaceIds?.every((id) => id.startsWith("ams-")) ||
        (change.issueId && !data.issues.some((i) => i.id === change.issueId && i.spaceId.startsWith("ams-"))))
        throw new Error("Invalid inventory change.");
      return applyChange(data, change);
    }, createInitialData());
    return { data, pack };
  } catch (error) {
    loadCatalogue(previous, examples);
    throw error;
  }
}
export const spaceById = (data, id) => data.spaces.find((s) => s.id === id);
export const hotelDate = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
const copy = (value) => structuredClone(value);
// An ordered replacement is still outstanding until the issue is resolved.
export const isActiveIssue = (issue) => issue.status !== "Resolved";
export const countObjects = (space) =>
  Object.values(space.items).reduce((total, quantity) => total + quantity, 0);
const unique = (values) => [...new Set(values)];
const fail = (message) => {
  throw new Error(message);
};
const integer = (value) => Number.isInteger(value) && value > 0;
function nextId(rows, prefix) {
  let number = rows.length + 1;
  while (rows.some((row) => row.id === `${prefix}-${number}`)) number++;
  return `${prefix}-${number}`;
}
const pendingQty = (data, spaceId, productId, exceptId) =>
  data.issues
    .filter(
      (i) =>
        isActiveIssue(i) &&
        i.spaceId === spaceId &&
        i.productId === productId &&
        i.id !== exceptId,
    )
    .reduce((n, i) => n + (i.qty || 0), 0);
const used = (space, product) =>
  product.kind === "finish"
    ? space.finishes.some((f) => f.productId === product.id)
    : space.items[product.id] === null || space.items[product.id] > 0;

// Intersect hotel, floor and selected-room filters; never broaden a selected scope.
export function getScope(data, hotelId, floor = "all", selectedIds = []) {
  const ids = new Set(selectedIds);
  return data.spaces.filter(
    (s) =>
      (hotelId === "all" || s.hotelId === hotelId) &&
      (floor === "all" || s.floor === floor) &&
      (!ids.size || ids.has(s.id)),
  );
}

// Objects use unit counts. Finishes use surface applications and recorded area;
// a missing measurement stays unknown instead of being presented as zero.
export function aggregate(data, spaceIds) {
  const ids = new Set(spaceIds),
    scope = data.spaces.filter((s) => ids.has(s.id)),
    rows = [];
  for (const product of products) {
    const locations = scope.filter((s) => used(s, product));
    if (!locations.length) continue;
    const applications = locations.flatMap((s) =>
      s.finishes.filter((f) => f.productId === product.id),
    );
    rows.push({
      productId: product.id,
      kind: product.kind,
      quantity:
        product.kind === "object"
          ? locations.reduce((n, s) => n + (s.items[product.id] || 0), 0)
          : null,
      spaceIds: locations.map((s) => s.id),
      uncounted: locations.filter((s) => s.items[product.id] === null).length,
      provisional: applications.filter((f) => f.provisional).length,
      applications: applications.length,
      area:
        product.kind === "finish" &&
        applications.every((f) => Number.isFinite(f.area))
          ? applications.reduce((n, f) => n + f.area, 0)
          : null,
      issueCount: data.issues.filter(
        (i) =>
          isActiveIssue(i) && ids.has(i.spaceId) && i.productId === product.id,
      ).length,
    });
  }
  return rows;
}

// Show the whole source list only at hotel level. Floor and selection filters
// must never pull in items for which no location is known.
export function catalogueRows(data, ids, catalogue, showUnplaced) {
  const rows = aggregate(data, ids);
  if (!showUnplaced) return rows;
  const byId = new Map(rows.map((r) => [r.productId, r]));
  return catalogue.flatMap((p) => byId.get(p.id) || (p.hotelId ? {
    productId: p.id, kind: p.kind, spaceIds: [], quantity: null, applications: 0,
    provisional: 0, uncounted: 0, area: null, issueCount: 0,
  } : []));
}

export const spaceTypes = ["Guest room", "Corridor", "Public space", "Service", "Outdoor"];

// Keep the plan and all existing references anchored to the space ID.
function changeSpace(data, request) {
  const adding = request.action === "space-add";
  if (!Array.isArray(request.spaceIds) || request.spaceIds.length !== 1) fail("Choose one space.");
  const [id] = request.spaceIds;
  const before = spaceById(data, id);
  const hotelId = adding ? request.hotelId : before?.hotelId;
  if (!hotels.some((h) => h.id === hotelId)) fail("Choose a hotel.");
  if (adding && (before || !id.startsWith(hotelId + "-local-") || !/^[a-z0-9-]+$/i.test(id)))
    fail("Choose a new space identifier.");
  const unmapped = adding || before.unmapped;
  const floor = unmapped ? request.floor : before.floor;
  if (!hotelLevels(hotelId).some((level) => level.id === floor)) fail("Choose a floor.");
  const clean = (value) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  const name = clean(request.name), mapLabel = clean(request.mapLabel);
  const notes = typeof request.notes === "string" ? request.notes.trim() : "";
  if (!name || name.length > 80) fail("Enter a space name of up to 80 characters.");
  if (mapLabel.length > 24 || notes.length > 500) fail("Check the length of the label and notes.");
  if (!spaceTypes.includes(request.type) && (adding || request.type !== before.type)) fail("Choose a space type.");
  if ((name !== before?.name || floor !== before?.floor) && data.spaces.some((s) =>
    s.hotelId === hotelId && s.floor === floor && s.id !== id && clean(s.name).toLowerCase() === name.toLowerCase()))
    fail("This floor already has a space with that name.");
  const result = copy(data);
  const space = adding ? { id, hotelId, unmapped: true, items: {}, finishes: [], verified: null,
    ...(interior && hotelId === "ams" ? { interiorSheet: "", itemLabels: {} } : {}) } : spaceById(result, id);
  const details = [];
  if (adding) {
    result.spaces.push(space);
    details.push(name);
  } else {
    if (name !== before.name) {
      space.aliases = unique([...(before.aliases || []), before.name]);
      details.push(before.name + " → " + name);
    }
    if (request.type !== before.type) {
      space.planType = before.planType || before.type;
      details.push(before.type + " → " + request.type);
    }
    if (floor !== before.floor) details.push("Floor " + before.floor + " → " + floor);
    if (mapLabel !== (before.mapLabel || "")) details.push(mapLabel ? "Plan label · " + mapLabel : "Plan label cleared");
    if (notes !== (before.notes || "")) details.push(notes ? "Notes updated" : "Notes cleared");
    if (!details.length) fail("Make a change before saving.");
  }
  Object.assign(space, { name, floor, type: request.type, notes, mapLabel });
  result.history.unshift({
    id: nextId(result.history, "change"), spaceId: id, date: request.date || hotelDate(),
    type: adding ? "Space added" : name !== before.name ? "Space renamed" : "Space updated",
    note: details.join(" · "), reason: "Space details", actor: hotelId === "ams" ? "Hotel team" : "Demo user",
  });
  return result;
}

// Validate every affected space before changing a cloned snapshot. Callers can
// display validation errors without leaving a batch update partially applied.
export function applyChange(data, request) {
  if (request.action === "space-add" || request.action === "space-edit") return changeSpace(data, request);
  const {
    action,
    productId,
    reason = "",
    note = "",
    replacementId,
    photoIds: providedPhotos = [],
  } = request;
  const supported = [
    "report",
    "replace",
    "add",
    "remove",
    "ordered",
    "resolve",
    "finish",
    "finish-add",
    "finish-remove",
    "dismiss",
  ];
  if (!supported.includes(action)) fail("Choose a supported action.");
  if (
    !Array.isArray(providedPhotos) ||
    providedPhotos.length > 3 ||
    Array.from(providedPhotos).some(
      (id) => typeof id !== "string" || !id.trim(),
    )
  )
    fail("Choose up to three valid photo references.");
  const photoIds = unique(providedPhotos);
  const linked = request.issueId
    ? data.issues.find((i) => i.id === request.issueId)
    : null;
  if (["ordered", "resolve"].includes(action)) {
    if (!linked) fail("Choose an existing issue.");
    if (linked.status === "Resolved") fail("This issue is already resolved.");
    if (action === "ordered" && linked.status === "Ordered") return copy(data);
  }
  const product = productById(linked ? linked.productId : productId);
  if (!product) fail("Choose a catalogue item.");
  const ids = linked ? [linked.spaceId] : unique(request.spaceIds || []);
  if (!ids.length) fail("Choose at least one space.");
  const targets = ids.map((id) => spaceById(data, id));
  if (targets.some((s) => !s)) fail("A selected space no longer exists.");
  const permitted = (item) => targets.every((s) => productsForHotel(s.hotelId).includes(item));
  if (!permitted(product)) fail("This item belongs to a different hotel.");
  const date = product.hotelId ? (request.date || hotelDate()) : DEMO_DATE;
  if (action === "dismiss") {
    const [s] = targets;
    const match = s.finishes.find((f) => f.id === request.finishId && f.productId === product.id);
    if (targets.length !== 1 || (product.kind === "object" ? s.items[product.id] !== null : !match?.provisional))
      fail("Only an unconfirmed suggestion can be dismissed.");
    if (data.issues.some((i) => i.spaceId === s.id && i.productId === product.id && isActiveIssue(i)))
      fail("Resolve the open issue first.");
    const result = copy(data), updated = spaceById(result, s.id);
    if (match) updated.finishes = updated.finishes.filter((f) => f.id !== match.id);
    else delete updated.items[product.id];
    result.history.unshift({ id: nextId(result.history, "change"), spaceId: s.id,
      productId: product.id, type: "Suggestion dismissed", date, reason: "Inventory update",
      actor: "Hotel team", note: "Not present in this space.", qty: null });
    return result;
  }
  if (["finish", "finish-add", "finish-remove"].includes(action)) {
    const adding = action === "finish-add", removing = action === "finish-remove";
    if (!Array.isArray(request.spaceIds) || request.spaceIds.length !== 1)
      fail("Choose exactly one space for a finish record.");
    if (product.kind !== "finish")
      fail("Choose a paint or finish specification.");
    const s = targets[0],
      applied = adding ? null : s.finishes.find((f) => f.id === request.finishId),
      area = removing ? null : request.area,
      surface = removing || request.surface === undefined ? applied?.surface :
        typeof request.surface === "string" ? request.surface.trim().replace(/\s+/g, " ") : "";
    if (!adding && !applied) fail("Choose an existing applied finish.");
    if (removing && applied.productId !== product.id) fail("Choose the original finish.");
    if (adding || surface !== applied.surface) {
      if (!surface || surface.length > 80)
        fail("Name the surface using 1 to 80 characters.");
      // Distinct surfaces can share paint; a duplicate surface would double-count it.
      if (s.finishes.some((f) => f.id !== applied?.id &&
        f.surface.trim().replace(/\s+/g, " ").toLowerCase() === surface.toLowerCase()))
        fail("This surface is already recorded. Edit its existing finish instead.");
    }
    if (
      area !== null &&
      !(typeof area === "number" && Number.isFinite(area) && area >= 0)
    )
      fail("Enter a surface area of zero or more, or leave it unrecorded.");
    if (typeof note !== "string") fail("Enter a text note.");
    // An issue refers to a room and product, so do not orphan it by changing
    // the last surface using that product while its issue is still open.
    const retainsOld = s.finishes.some(
      (f) => applied && f.id !== applied.id && f.productId === applied.productId,
    );
    if (
      !adding && (removing || applied.productId !== product.id) &&
      !retainsOld &&
      data.issues.some(
        (i) =>
          isActiveIssue(i) &&
          i.spaceId === s.id &&
          i.productId === applied.productId,
      )
    )
      fail(
        `Resolve the existing issue for this finish in ${s.name} before changing its specification.`,
      );
    const result = copy(data),
      finishes = spaceById(result, s.id).finishes,
      finishId = adding ? nextId(finishes, "finish") : applied.id;
    if (adding) finishes.push({ id: finishId, surface, productId: product.id, area });
    else if (removing) finishes.splice(finishes.findIndex((f) => f.id === finishId), 1);
    else {
      const updated = finishes.find((f) => f.id === finishId);
      updated.surface = surface;
      updated.productId = product.id;
      updated.area = area;
      delete updated.provisional;
    }
    result.history.unshift({
      id: nextId(result.history, "change"),
      spaceId: s.id,
      productId: applied?.productId || product.id,
      previousProductId: applied?.productId || null,
      newProductId: removing ? null : product.id,
      replacementId: removing ? null : product.id,
      finishId,
      surface: applied && applied.surface !== surface ? applied.surface + " → " + surface : surface,
      previousArea: applied?.area ?? null,
      area,
      qty: null,
      type: removing ? "Finish removed" : adding ? "Finish added" : applied.provisional ? "Finish confirmed" : "Finish updated",
      reason: reason || (adding ? "Inventory update" : "Finish specification update"),
      note: note.trim(),
      photoIds: [...photoIds],
      date,
      actor: product.hotelId ? "Hotel team" : "Demo user",
    });
    return result;
  }
  const qty =
    product.kind === "finish" ? null : linked ? linked.qty : request.qty;
  if (product.kind === "object" && !integer(qty))
    fail("Enter a whole quantity of at least one.");
  if (
    ["replace", "add", "remove"].includes(action) &&
    product.kind !== "object"
  )
    fail("Use the finish record to update an applied finish.");
  if (action !== "add" && targets.some((s) => !used(s, product)))
    fail("This item is not recorded in every selected space.");
  if (action === "report" && !note.trim()) fail("Describe the issue.");
  if (action === "report")
    for (const s of targets) {
      if (
        product.kind === "object" &&
        qty + pendingQty(data, s.id, product.id) > (s.items[product.id] || 0)
      )
        fail(
          `The affected quantity in ${s.name} exceeds the unreported items.`,
        );
      if (
        product.kind === "finish" &&
        data.issues.some(
          (i) =>
            isActiveIssue(i) &&
            i.spaceId === s.id &&
            i.productId === product.id,
        )
      )
        fail(`There is already an open issue for this finish in ${s.name}.`);
    }
  const outcome = action === "resolve" ? request.outcome : null;
  if (
    action === "resolve" &&
    !["Repaired", "Replaced", "Repainted", "Removed"].includes(outcome)
  )
    fail("Choose how the issue was resolved.");
  if (
    action === "resolve" &&
    ((product.kind === "finish" && outcome !== "Repainted") ||
      (product.kind === "object" && outcome === "Repainted"))
  )
    fail("Choose an outcome appropriate to this item.");
  const replacement = productById(replacementId || product.id);
  const replacing = action === "replace" || outcome === "Replaced";
  if (replacing && (!replacement || replacement.kind !== "object" || !permitted(replacement)))
    fail("Choose an object as the replacement.");
  // A like-for-like replacement changes history, not the installed unit total.
  const reduces =
    action === "remove" ||
    outcome === "Removed" ||
    (replacing && replacement.id !== product.id);
  if (
    action === "replace" ||
    action === "remove" ||
    (action === "resolve" && product.kind === "object")
  )
    for (const s of targets) {
      if (qty > (s.items[product.id] || 0))
        fail(`There are fewer recorded items than the quantity in ${s.name}.`);
      if (
        (s.items[product.id] || 0) - qty <
        pendingQty(data, s.id, product.id, linked?.id)
      )
        fail(
          `Resolve the reported items in ${s.name} through their existing issues first.`,
        );
    }
  // All validation has passed. Reporting damage records evidence but does not
  // remove installed objects; quantities change only through an inventory action.
  const result = copy(data);
  const log = (s, type, extra = {}) =>
    result.history.unshift({
      id: nextId(result.history, "change"),
      spaceId: s.id,
      productId: product.id,
      qty,
      type,
      reason: linked?.reason || reason || "Inventory update",
      note: note.trim() || linked?.note || "",
      photoIds: [...photoIds],
      date,
      actor: product.hotelId ? "Hotel team" : "Demo user",
      ...extra,
    });
  for (const original of targets) {
    const s = spaceById(result, original.id);
    if (action === "report") {
      result.issues.push({
        id: product.hotelId === "ams"
          ? nextId(result.issues.filter((i) => i.spaceId.startsWith("ams-")), "ams-issue")
          : nextId(result.issues, "issue"),
        spaceId: s.id,
        productId: product.id,
        qty,
        reason: reason || "Damaged",
        note: note.trim(),
        photoIds: [...photoIds],
        status: "Open",
        date,
      });
      log(s, "Issue reported");
    } else if (action === "ordered") {
      result.issues.find((i) => i.id === linked.id).status = "Ordered";
      log(s, "Ordered");
    } else {
      if (action === "add")
        s.items[product.id] = (s.items[product.id] || 0) + qty;
      if (reduces) s.items[product.id] -= qty;
      if (replacing && replacement.id !== product.id)
        s.items[replacement.id] = (s.items[replacement.id] || 0) + qty;
      if (action === "resolve") {
        const issue = result.issues.find((i) => i.id === linked.id);
        issue.status = "Resolved";
        issue.outcome = outcome;
        issue.resolvedDate = date;
      }
      log(
        s,
        outcome ||
          { replace: "Replaced", add: original.items[product.id] === null ? "Quantity recorded" : "Added", remove: "Removed" }[action],
        replacing ? { replacementId: replacement.id } : {},
      );
    }
  }
  return result;
}
