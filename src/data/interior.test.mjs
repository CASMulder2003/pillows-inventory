import test from "node:test";
import assert from "node:assert/strict";
import { reviewKey, sealReview, decryptReview } from "./reviewKey.js";
import { itemName, matchingSpaces } from "../app/selectors.js";
import { buildAmsterdamPlan } from "./amsterdam.js";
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
