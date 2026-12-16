import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useMedia } from "../media/Media.jsx";
import {
  hotels,
  createInitialData,
  getScope,
  aggregate,
  applyChange,
  spaceById,
  isActiveIssue,
  productsForHotel,
  hotelDate,
} from "../data/inventory.js";
import { initialFilters, levelName } from "./selectors.js";
import { useNavigation } from "./useNavigation.js";
import { usePreferences } from "./usePreferences.js";
import { reviewJSON } from "../data/interior.js";
import { saveDraft } from "../data/reviewDraft.js";

const WorkspaceContext = createContext(null);
const messages = {
  "finish-add": "Surface added. Paint and finish totals are updated.",
  "finish-remove": "Surface removed from this space.",
  finish: "Room finish updated. The previous specification is in history.",
  report: "Issue recorded. Installed quantities are unchanged.",
  ordered: "Issue marked as ordered.",
  resolve: "Issue resolved. Quantities and history are updated.",
};
function initialData() {
  const data = createInitialData();
  data.issues.find((issue) => issue.id === "initial-lamp-0").photoIds = [
    "sample-damage",
  ];
  return data;
}
function hotelsForAccess(access) {
  // Demonstration only. Django must enforce the actual account permissions later.
  return hotels.filter(
    (hotel) =>
      access === "Central oversight" ||
      (access === "Assigned hotels"
        ? ["ams", "ghent"].includes(hotel.id)
        : hotel.id === "ams"),
  );
}

// Shared state lives here because it survives moving between rooms, totals and forms.
// Draft fields belong to their forms; camera gestures belong to useMapCamera.
export function WorkspaceProvider({ children, review, openFile, updateProduct, createProduct }) {
  const [data, setData] = useState(() => review?.data || initialData());
  const [changes, setChanges] = useState(review?.pack.changes || []);
  const { photos, productPhotos } = useMedia();
  // The app runs without a server. Track the three kinds of unsaved edits by
  // reference so we never have to serialise the photo library on each click.
  const saved = useRef({ review, changes, productPhotos });
  const session = review?.session;
  const [storageError, setStorageError] = useState(session?.unavailable
    ? "Local edits unavailable. Original inventory opened. Save a copy to keep changes." : "");
  const [saving, setSaving] = useState(false);
  const queue = useRef(Promise.resolve(session?.revision));
  const latest = useRef(null);
  function hasEdits() {
    return review && (review !== saved.current.review || changes !== saved.current.changes ||
      review.pack.products.some(({ id }) => productPhotos[id] !== saved.current.productPhotos[id]));
  }
  function markExported() {
    saved.current = { review, changes, productPhotos };
  }
  // Keep the key in memory only. Queue writes so rapid edits can't race each
  // other, and stop if a second tab has committed a newer inventory.
  useEffect(() => {
    if (!session?.key || storageError || !hasEdits()) return;
    const snapshot = { review, changes, productPhotos };
    latest.current = snapshot;
    setSaving(true);
    queue.current = queue.current.then(async (revision) => {
      if (revision == null || latest.current !== snapshot) return revision;
      const json = reviewJSON(review.pack, changes, photos, productPhotos);
      const next = await saveDraft(session.assetUrl, session.key, json, revision);
      if (latest.current === snapshot) {
        saved.current = snapshot;
        setSaving(false);
      }
      return next;
    }).catch((e) => {
      setSaving(false);
      setStorageError(e.code === "STALE_DRAFT"
        ? "Another tab saved changes. Save a copy of your work before reopening."
        : "Could not save on this device. Save a copy to keep your changes.");
    });
  }, [review, changes, productPhotos]);
  useEffect(() => {
    if (!review) return;
    function warn(e) {
      if (!hasEdits()) return;
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [review, changes, productPhotos]);
  const [hotelId, setHotel] = useState(review ? "all" : "ams");
  const [access, setAccess] = useState("Central oversight");
  const [signedOut, setSignedOut] = useState(false);
  const [filters, setFilters] = useState(() => structuredClone(initialFilters));
  const [selected, setSelected] = useState([]);
  const [scopeIds, setScopeIds] = useState([]);
  const [view, setView] = useState("plan");
  const [sort, setSort] = useState({ key: "name", dir: 1 });
  const [selectMode, setSelectMode] = useState(false);
  const [floor, setFloor] = useState("G");
  const [planQuery, setPlanQuery] = useState("");
  const [planFocus, setPlanFocus] = useState(null);
  const [planPage, setPlanPage] = useState(0);
  const preferences = usePreferences();
  const allowedHotels = hotelsForAccess(access);
  const allowedHotelIds = allowedHotels.map((hotel) => hotel.id);
  const navigationSnapshot = useMemo(() => ({
    hotelId, filters, selected, scopeIds, view, sort, selectMode,
    floor, planQuery, planFocus, planPage,
  }), [hotelId, filters, selected, scopeIds, view, sort, selectMode,
    floor, planQuery, planFocus, planPage]);
  function restoreNavigationSnapshot(saved) {
    setHotel(saved.hotelId);
    setFilters(saved.filters);
    setSelected(saved.selected);
    setScopeIds(saved.scopeIds);
    setView(saved.view);
    setSort(saved.sort);
    setSelectMode(saved.selectMode);
    setFloor(saved.floor);
    setPlanQuery(saved.planQuery);
    setPlanFocus(saved.planFocus);
    setPlanPage(saved.planPage);
  }
  const navigation = useNavigation(hotelId, {
    snapshot: navigationSnapshot,
    restoreSnapshot: restoreNavigationSnapshot,
    canRestoreSnapshot: (saved) => saved && (allowedHotelIds.includes(saved.hotelId) ||
      saved.hotelId === "all" && allowedHotels.length > 1),
  });
  const { route, visit, back, resetNavigation } = navigation;
  const accessibleData = {
    ...data,
    spaces: data.spaces.filter((space) =>
      allowedHotelIds.includes(space.hotelId),
    ),
  };
  const hotelSpaces = getScope(accessibleData, hotelId);
  const hotelSpaceIds = hotelSpaces.map((space) => space.id);
  const hotel = allowedHotels.find((item) => item.id === hotelId);
  const catalogueProducts = productsForHotel(hotelId).filter((p) => !p.hotelId || allowedHotelIds.includes(p.hotelId));
  const reviewing = Boolean(review && ["ams", "all"].includes(hotelId));
  const totals = aggregate(data, hotelSpaceIds);
  const openIssues = data.issues.filter(
    (issue) => isActiveIssue(issue) && hotelSpaceIds.includes(issue.spaceId),
  );
  const scoped = getScope(
    accessibleData,
    hotelId,
    filters.catalogue.floor,
    scopeIds,
  );
  const scopedIds = scoped.map((space) => space.id);
  const wholeScope =
    hotelId === "all" ? "All accessible hotels" : "Entire hotel";
  const catalogueScope =
    filters.catalogue.floor === "all"
      ? wholeScope
      : levelName(hotelId, filters.catalogue.floor);
  const filter = filters[route.page] || {};
  const setFilter = (key, value) =>
    setFilters((previous) => ({
      ...previous,
      [route.page]: { ...previous[route.page], [key]: value },
    }));

  function resetHotel(id, options) {
    const next = {
      ...navigationSnapshot, hotelId: id, floor: id === "ams" ? "G" : "1",
      planPage: 0, selectMode: false, planQuery: "", planFocus: null,
      selected: [], scopeIds: [], filters: structuredClone(initialFilters),
    };
    restoreNavigationSnapshot(next);
    resetNavigation(next, options);
  }
  function switchHotel(id) {
    if (
      allowedHotelIds.includes(id) ||
      (id === "all" && allowedHotels.length > 1)
    )
      resetHotel(id);
  }
  function changeAccess(nextAccess) {
    const available = hotelsForAccess(nextAccess);
    setAccess(nextAccess);
    resetHotel(
      available.some((item) => item.id === hotelId) ? hotelId : available[0].id,
      { invalidate: true },
    );
  }
  const openSpace = (id) => visit({ page: "space", id, tab: "contents" });
  function showOnPlan(space) {
    if (hotelId !== space.hotelId) {
      if (!allowedHotelIds.includes(space.hotelId)) return;
      setHotel(space.hotelId);
      setSelected([]);
      setScopeIds([]);
      setFilters(structuredClone(initialFilters));
    }
    setView("plan");
    setSelectMode(false);
    setFloor(space.floor);
    setPlanPage(0);
    setPlanQuery("");
    setPlanFocus(space.id);
    visit({ page: "spaces" });
  }
  function openProduct(id, { allSpaces = false } = {}) {
    const fromCatalogue = route.page === "catalogue" && !allSpaces;
    visit({
      page: "product",
      id,
      tab: "details",
      all: false,
      scope: fromCatalogue ? scopedIds : hotelSpaceIds,
      scoped:
        fromCatalogue &&
        (scopeIds.length > 0 || filters.catalogue.floor !== "all"),
    });
  }
  const openForm = (action, { productId, spaceIds, issueId } = {}) =>
    visit({ page: "form", action, productId, spaceIds, issueId });
  function commit(request, { stay = false } = {}) {
    // applyChange returns a new snapshot only after the entire request passes validation.
    const linked = request.issueId && data.issues.find((i) => i.id === request.issueId);
    const spaceIds = linked ? [linked.spaceId] : request.spaceIds;
    const record = review && spaceIds?.every((id) => id.startsWith("ams-"));
    if (record && changes.length >= 9999) throw new Error("This inventory has reached its change limit.");
    const change = record ? { ...request, spaceIds, date: hotelDate() } : request;
    setData(applyChange(data, change));
    if (record) setChanges((previous) => [...previous, change]);
    if (stay) {
      navigation.setNotice(request.action === "space-edit" ? "Space updated." : "");
      return;
    }
    if (request.action === "dismiss") {
      navigation.setNotice("Suggestion removed from this space. The catalogue still holds the specification.");
      return;
    }
    back({ notice: messages[request.action] ||
      "Change saved. Quantities and history are updated." });
  }
  function openInteriorSheet(sheet) {
    setScopeIds([]);
    setFilters((previous) => ({ ...previous, catalogue: { ...initialFilters.catalogue, sheet } }));
    visit({ page: "catalogue" });
  }
  const toggle = (id) =>
    setSelected((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );
  function selectedTotals() {
    setScopeIds([...selected]);
    setFilters((previous) => ({
      ...previous,
      catalogue: { ...initialFilters.catalogue },
    }));
    visit({ page: "catalogue" });
  }
  function labelSpace(value) {
    const space = typeof value === "string" ? spaceById(data, value) : value;
    return (
      space.name +
      (hotelId === "all"
        ? " · " + hotels.find((item) => item.id === space.hotelId).name
        : "")
    );
  }
  function logout() {
    // Reset all in-memory data, including the private catalogue and its photos.
    // The portable HTML file has its own embedded data and no code prompt.
    if (!document.getElementById("interior-data")) return window.location.reload();
    setSignedOut(true);
    resetNavigation(navigationSnapshot, { invalidate: true });
  }
  const value = {
    ...navigation,
    ...preferences,
    catalogueProducts, reviewing, review, changes, openFile, openInteriorSheet, updateProduct, createProduct,
    hasEdits, markExported, saving, storageError,
    data,
    hotelId,
    hotel,
    access,
    changeAccess,
    signedOut,
    setSignedOut,
    logout,
    filters,
    setFilters,
    filter,
    setFilter,
    selected,
    setSelected,
    scopeIds,
    setScopeIds,
    view,
    setView,
    sort,
    setSort,
    selectMode,
    setSelectMode,
    floor,
    setFloor,
    planQuery,
    setPlanQuery,
    planFocus,
    setPlanFocus,
    planPage,
    setPlanPage,
    allowedHotels,
    accessibleData,
    hotelSpaces,
    hotelSpaceIds,
    totals,
    openIssues,
    scoped,
    scopedIds,
    wholeScope,
    catalogueScope,
    switchHotel,
    openSpace,
    showOnPlan,
    openProduct,
    openForm,
    commit,
    toggle,
    selectedTotals,
    labelSpace,
  };
  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value)
    throw new Error("useWorkspace must be called inside WorkspaceProvider.");
  return value;
}
