import { useState } from "react";
import { openInterior } from "./data/inventory.js";
import { saveSpecification } from "./data/fixtures.js";
import { WorkspaceProvider, useWorkspace } from "./app/WorkspaceContext.jsx";
import { AppShell } from "./components/AppShell.jsx";
import { ReviewAccess } from "./components/ReviewAccess.jsx";
import { Button } from "./components/ui.jsx";
import { MediaProvider } from "./media/Media.jsx";
import { Overview } from "./pages/Overview.jsx";
import { Spaces } from "./pages/Spaces.jsx";
import { Catalogue } from "./pages/Catalogue.jsx";
import { SpaceDetail } from "./pages/SpaceDetail.jsx";
import { ProductDetail } from "./pages/ProductDetail.jsx";
import { Issues } from "./pages/Issues.jsx";
import { History } from "./pages/History.jsx";
import { Suppliers } from "./pages/Suppliers.jsx";
import { Account } from "./pages/Account.jsx";
import { Settings } from "./pages/Settings.jsx";
import { ChangeForm } from "./changes/ChangeForm.jsx";
import { FinishForm } from "./changes/FinishForm.jsx";

const screens = {
  overview: Overview,
  spaces: Spaces,
  catalogue: Catalogue,
  space: SpaceDetail,
  product: ProductDetail,
  issues: Issues,
  history: History,
  suppliers: Suppliers,
  supplier: Suppliers,
  account: Account,
  settings: Settings,
  form: ChangeForm,
  finish: FinishForm,
};

function Workspace() {
  const { route, signedOut, setSignedOut, resolvedAppearance, review } = useWorkspace();
  const Screen = screens[route.page] || Overview;
  // A new record gets a fresh form draft; changing unrelated shared state does not reset it.
  const screenKey = [
    route.page,
    route.id,
    route.issueId,
    route.productId,
    route.action,
    route.spaceId,
    route.finishId,
  ]
    .filter(Boolean)
    .join(":");
  return (
    <div
      id="pillows-workspace"
      data-theme={resolvedAppearance}
    >
      {!review ? (
        <ReviewAccess />
      ) : signedOut ? (
        <div className="pw-signed-out">
          <div className="pw-brand">
            PILLOWS<small>PROPERTY CATALOGUE</small>
          </div>
          <h1>Catalogue closed</h1>
          <Button primary onClick={() => setSignedOut(false)}>
            Reopen catalogue
          </Button>
        </div>
      ) : (
        <AppShell>
          <Screen key={screenKey} />
        </AppShell>
      )}
    </div>
  );
}

// App only assembles providers and the current screen. Feature code lives in its own module.
export default function App() {
  const [review, setReview] = useState(() => {
    // Only private offline copies can bootstrap from embedded data.
    if (window.location.protocol !== "file:") return null;
    const embedded = document.getElementById("interior-data");
    return embedded ? openInterior(embedded.textContent) : null;
  });
  const pack = review?.pack;
  const [, refreshDemo] = useState(0);
  function openFile(text, session) {
    if (!review && !session) throw new Error("Enter the inventory access code first.");
    const next = openInterior(text);
    setReview({ ...next, session, revision: (review?.revision || 0) + 1 });
  }
  // Keep the file revision stable when correcting a shared specification.
  // Remounting the workspace here would discard the room edits and photos.
  function updateProduct(product, newSupplierName) {
    const updated = saveSpecification(product, newSupplierName);
    if (updated) setReview({ ...review, pack: updated });
    else refreshDemo((n) => n + 1);
    return product;
  }
  function createProduct(fields, newSupplierName) {
    return updateProduct({
      ...fields, id: fields.hotelId + "-local-" + crypto.randomUUID(),
      sources: [], components: [], photoIds: [],
    }, newSupplierName);
  }
  return (
    <MediaProvider key={review?.revision || 0} initialPhotos={pack?.photos}
      initialProductPhotos={pack && Object.fromEntries(pack.products.map((p) => [p.id, p.photoIds]))}>
      <WorkspaceProvider review={review} openFile={openFile} updateProduct={updateProduct} createProduct={createProduct}>
        <Workspace />
      </WorkspaceProvider>
    </MediaProvider>
  );
}
