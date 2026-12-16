import test from "node:test";
import assert from "node:assert/strict";
import { reviewKey, sealReview, decryptReview } from "./reviewKey.js";
import { itemName, matchingSpaces } from "../app/selectors.js";
import { buildAmsterdamPlan } from "./amsterdam.js";
import { saveSpecification } from "./fixtures.js";
import { reviewJSON } from "./interior.js";
import {
  aggregate, applyChange, catalogueRows, getScope, openInterior,
  productById, productsForHotel, spaceById, suppliers,
} from "./inventory.js";

const rooms = ["ams-101", "ams-103"];
const lamp = "ams-test-lamp", paint = "ams-test-paint", spare = "ams-test-spare";

test("review requires the right code and an intact encrypted file", async () => {
  const text = JSON.stringify(reviewFile());
  const key = await reviewKey("01234567-89ABCDEF-01234567-89ABCDEF");
  const bytes = await sealReview(text, key);
  assert.notDeepEqual(bytes, await sealReview(text, key));
  const copied = await reviewKey("  0123456789abcdef0123456789abcdef\n");
  assert.equal(await decryptReview(bytes, copied), text);
  assert.throws(() => reviewKey("1234"));
  const wrong = await reviewKey("0".repeat(32));
  await assert.rejects(decryptReview(bytes, wrong));
  bytes[12] ^= 1;
  await assert.rejects(decryptReview(bytes, key));
});

function reviewFile() {
  return {
    format: "pillows-amsterdam-1",
    suppliers: [{ id: "ams-test", name: "Example supplier" }],
    products: [lamp, paint, spare].map((id, i) => ({
      id, name: id, kind: id === paint ? "finish" : "object", supplierId: "ams-test",
      sources: [{ sheet: "Example", row: i + 1, surface: "Wall" }],
      photoIds: [], components: [],
    })),
    placements: Object.fromEntries(rooms.map((id) => [
      id, { sheet: "Example", status: "pilot", products: [lamp, paint] },
    ])),
    photos: {}, changes: [],
  };
}

test("reception and valet have distinct labels, searches and counts for a shared item", () => {
  const file = reviewFile();
  const front = "ams-G-front-corridor", hall = "ams-G-entrance";
  const place = (label) => ({ sheet: "Reception", status: "review", products: [lamp], itemLabels: { [lamp]: label } });
  file.placements = { [front]: place("Front lamp"), [hall]: place("Hall lamp") };
  const { data } = openInterior(JSON.stringify(file));
  const spaces = getScope(data, "ams");
  assert.equal(matchingSpaces(spaces, "reception")[0].id, front);
  assert.equal(matchingSpaces(spaces, "main corridor")[0].id, front);
  assert.equal(matchingSpaces(spaces, "valet")[0].id, hall);
  assert.ok(!matchingSpaces(spaces, "reception").some((s) => s.id === hall));
  const plan = buildAmsterdamPlan(spaces, "G");
  assert.equal(plan.shapes.find((s) => s.spaceId === front).shortLabel, "Reception");
  assert.equal(plan.shapes.find((s) => s.spaceId === hall).shortLabel, "Valet");
  assert.equal(itemName(productById(lamp), spaceById(data, front)), "Front lamp");
  assert.equal(itemName(productById(lamp), spaceById(data, hall)), "Hall lamp");
  const edited = applyChange(data, { action: "add", spaceIds: [hall], productId: lamp, qty: 1 });
  const totals = aggregate(edited, [front, hall]);
  assert.equal(totals.length, 1);
  assert.equal(totals[0].quantity, 1);
  assert.equal(totals[0].uncounted, 1);
});

test("suggestions leave counts unknown and unplaced items stay at hotel level", () => {
  const { data } = openInterior(JSON.stringify(reviewFile()));
  const catalogue = productsForHotel("ams");
  const ids = getScope(data, "ams").map((s) => s.id);
  assert.equal(spaceById(data, rooms[0]).items[lamp], null);
  assert.equal(data.issues.concat(data.history).some((r) => ids.includes(r.spaceId)), false);
  const all = catalogueRows(data, ids, catalogue, true);
  assert.equal(all.length, 3);
  assert.deepEqual(all.find((r) => r.productId === spare).spaceIds, []);
  const scoped = catalogueRows(data, rooms, catalogue, false);
  assert.equal(scoped.length, 2);
  assert.equal(scoped.find((r) => r.productId === lamp).uncounted, 2);
  assert.equal(scoped.find((r) => r.productId === paint).provisional, 2);
  assert.throws(() => applyChange(data, {
    action: "add", productId: lamp, spaceIds: ["ghent-101"], qty: 1,
  }));
});

test("saved room counts, confirmed finishes and dismissals replay independently", () => {
  const { data, pack } = openInterior(JSON.stringify(reviewFile()));
  const [first, second] = rooms;
  const finishId = spaceById(data, first).finishes[0].id;
  const changes = [
    { action: "add", spaceIds: [first], productId: lamp, qty: 2 },
    { action: "finish", spaceIds: [first], productId: paint, finishId, area: 12 },
    { action: "dismiss", spaceIds: [second], productId: lamp },
    { action: "dismiss", spaceIds: [second], productId: paint, finishId },
  ].map((change) => ({ ...change, date: "2026-01-02" }));
  const edited = changes.reduce(applyChange, data);
  const html = '<script id="interior-data" type="application/json">' +
    JSON.stringify({ ...pack, changes }) + '</script>';
  const reopened = openInterior(html).data;
  assert.deepEqual(reopened.history, edited.history);
  assert.deepEqual(aggregate(reopened, [second]), []);
  const totals = aggregate(reopened, rooms);
  assert.equal(totals.find((r) => r.productId === lamp).quantity, 2);
  const finish = totals.find((r) => r.productId === paint);
  assert.equal(finish.provisional, 0);
  assert.equal(finish.area, 12);
  assert.throws(() => applyChange(reopened, { ...changes[2], spaceIds: [first] }));
});

test("failed imports preserve the previous catalogue and supplier records", () => {
  const { pack } = openInterior(JSON.stringify(reviewFile()));
  const invalid = reviewFile();
  invalid.products[0].name = "Rejected item";
  invalid.suppliers[0].name = "Rejected supplier";
  invalid.placements["ams-missing"] = invalid.placements[rooms[0]];
  assert.throws(() => openInterior(JSON.stringify(invalid)));
  assert.equal(productById(lamp).name, pack.products[0].name);
  assert.equal(suppliers.find((s) => s.id === "ams-test").name, pack.suppliers[0].name);
});

test("renaming a mapped space keeps its drawing, former names, counts and issues after reopening", () => {
  const { data, pack } = openInterior(JSON.stringify(reviewFile()));
  const spaceIds = [rooms[0]], before = spaceById(data, rooms[0]);
  const rename = { action: "space-edit", spaceIds, type: "Public space",
    name: "  Garden    suite ", mapLabel: "Garden", notes: "Near the lift", floor: "R" };
  const changes = [
    { action: "add", spaceIds, productId: lamp, qty: 3 },
    { action: "report", spaceIds, productId: lamp, qty: 1, note: "Fault" },
    rename, { ...rename, name: "Park suite" },
  ].map((change) => ({ ...change, date: "2026-01-03" }));
  const edited = openInterior(reviewJSON(pack, changes, {}, {})).data;
  const space = spaceById(edited, rooms[0]);
  assert.equal(space.name, "Park suite");
  assert.equal(space.floor, before.floor);
  assert.equal(space.sourceCode, before.sourceCode);
  assert.equal(space.mapLabel, "Garden");
  assert.equal(space.notes, "Near the lift");
  assert.equal(space.items[lamp], 3);
  assert.equal(edited.issues.find((i) => i.spaceId === space.id).productId, lamp);
  assert.equal(edited.history[0].note, "Garden suite → Park suite");
  for (const q of ["Room 101", "Garden suite", "Park suite", "garden"])
    assert.ok(matchingSpaces(edited.spaces, q).includes(space));
  assert.equal(before.name, "Room 101");
  for (const name of ["  ", "x".repeat(81), "room    103"])
    assert.throws(() => applyChange(data, { ...rename, name }), /space name|already has/);
});

test("off-plan spaces accept new hotel specifications and suppliers without changing the map", () => {
  const { data } = openInterior(JSON.stringify(reviewFile()));
  const spaceIds = ["ams-local-test"], productId = "ams-local-light";
  const location = { action: "space-add", name: "Terrace store", type: "Service",
    spaceIds, hotelId: "ams", floor: "G", date: "2026-04-04" };
  for (const extra of [{ hotelId: "ghent" }, { floor: "99" }, { type: null }, { spaceIds: rooms }])
    assert.throws(() => applyChange(data, { ...location, ...extra }));
  const item = { id: productId, hotelId: "ams", name: "Cabinet light", kind: "object",
    sources: [], components: [], photoIds: [], supplierId: "" };
  const initial = saveSpecification(item);
  const restored = openInterior(reviewJSON(initial, [], {}, {}));
  assert.equal(restored.pack.products.at(-1).supplierId, "");
  const pack = saveSpecification({ ...item, name: "Desk light" }, "Workshop");
  const edits = [location, { action: "add", productId, spaceIds, qty: 4, date: location.date }];
  const reopened = openInterior(reviewJSON(pack, edits, {}, {}));
  assert.equal(productById(productId).name, "Desk light");
  assert.equal(suppliers.find((s) => s.id === productById(productId).supplierId).name, "Workshop");
  assert.ok(!productsForHotel("ghent").some((p) => p.id === productId));
  assert.equal(aggregate(reopened.data, spaceIds)[0].quantity, 4);
  assert.equal(spaceById(reopened.data, spaceIds[0]).unmapped, true);
  const plan = (state) => buildAmsterdamPlan(getScope(state, "ams", "G"), "G").shapes;
  assert.deepEqual(plan(reopened.data), plan(data));
  assert.throws(() => applyChange(reopened.data, location));
});

test("surface corrections survive export and cannot orphan an active issue", () => {
  const { pack } = openInterior(JSON.stringify(reviewFile()));
  const common = { productId: paint, spaceIds: [rooms[0]], finishId: "surface-" + paint, date: "2026-04-06" };
  const rename = { ...common, action: "finish", surface: "Headboard wall", area: 8 };
  const remove = { ...common, action: "finish-remove" };
  const corrected = openInterior(reviewJSON(pack, [rename], {}, {})).data;
  assert.equal(spaceById(corrected, rooms[0]).finishes[0].surface, "Headboard wall");
  const reported = applyChange(corrected, { ...common, action: "report", note: "Water stain" });
  assert.throws(() => applyChange(reported, remove), /Resolve/);
  const removed = openInterior(reviewJSON(pack, [rename, remove], {}, {})).data;
  assert.equal(spaceById(removed, rooms[0]).finishes.length, 0);
  assert.equal(spaceById(removed, rooms[1]).finishes.length, 1);
  assert.equal(removed.history[0].type, "Finish removed");
});

test("the collection keeps other hotels' example issues and isolates their edits from Amsterdam copies", () => {
  const { data } = openInterior(JSON.stringify(reviewFile()));
  const examples = ["ghent", "brussels", "zwolle", "deventer"];
  assert.equal(data.issues.length, 12);
  for (const hotelId of examples) {
    const records = data.issues.filter((i) => spaceById(data, i.spaceId)?.hotelId === hotelId);
    assert.equal(records.length, 3);
    for (const issue of records) assert.ok(productsForHotel(hotelId).includes(productById(issue.productId)));
  }
  assert.ok(!productsForHotel("ams").some((p) => p.id === "lamp"));
  const example = { id: "ghent-local-lamp", hotelId: "ghent", kind: "object", name: "Sample light" };
  assert.equal(saveSpecification(example, "Sample shop"), null);
  const pack = saveSpecification({ ...productById(lamp), name: "Updated light" });
  assert.ok(productsForHotel("all").some((p) => p.id === example.id));
  assert.ok(productsForHotel("ghent").some((p) => p.id === example.id));
  assert.ok(!productsForHotel("brussels").some((p) => p.id === example.id));
  const json = reviewJSON(pack, [], {}, {});
  assert.ok(!json.includes(example.id) && !json.includes("Sample shop"));
  assert.equal(openInterior(json).pack.products[0].name, "Updated light");
  assert.equal(productById(example.id), undefined);
});
