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

// Prefer direct name matches over secondary matches such as Wellness reception.
// A worksheet can cover several distinct spaces, so use their operational names first.
export function matchingSpaces(spaces, query, extra = () => "") {
  const q = query.trim().toLowerCase();
  if (!q) return spaces;
  const words = q.split(/\s+/);
  const rank = (s) => {
    const name = s.name.toLowerCase();
    if (name === q || (s.namedArea && s.sourceName?.toLowerCase() === q)) return 3;
    if (name.startsWith(q)) return 2;
    return Number(name.includes(q));
  };
  return spaces.filter((s) => {
    const text = [s.name, s.mapLabel, ...(s.aliases || []), s.namedArea ? s.sourceName : s.interiorSheet,
      s.sourceCode, extra(s)].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  }).sort((a, b) => rank(b) - rank(a));
}

export const itemName = (product, space) => space?.itemLabels?.[product.id] || product.name;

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
