import { hotelLevels, suppliers } from "../data/inventory.js";

export const initialFilters = {
  spaces: { query: "", floor: "all", type: "all" },
  catalogue: { query: "", floor: "all", kind: "all", category: "all", sheet: "all", unplaced: false },
  issues: { query: "", status: "active" },
  history: { query: "", reason: "all", mode: "changes" },
};
export const names = {
  overview: "Overview",
  spaces: "Spaces",
  catalogue: "Catalogue",
  issues: "Issues",
  suppliers: "Suppliers",
  history: "History",
  account: "Account",
  settings: "Settings",
};

export function levelName(hotelId, floor) {
  const levels = hotelLevels(hotelId);
  const level = levels.find((item) => item.id === floor);
  if (!level) return floor;
  const hasMultipleBuildings = levels.some(
    (item) => item.buildingId !== level.buildingId,
  );
  return `${hasMultipleBuildings ? level.buildingLabel + " · " : ""}${level.label}`;
}
export const dateLabel = (date) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });

// Search uses the same product fields in the header and catalogue.
export function productMatches(product, query) {
  const search = [product, ...(product.components || [])].flatMap((p) => [
    p.name, p.code, p.colour, p.finish, p.description, p.dimensions,
    suppliers.find((s) => s.id === p.supplierId)?.name,
  ]);
  for (const source of product.sources || []) search.push(source.sheet, source.code);
  const normalise = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/van oost/g, "vanoost");
  const text = normalise(search.join(" "));
  return normalise(query.trim()).split(/\s+/).every((word) => text.includes(word));
}
