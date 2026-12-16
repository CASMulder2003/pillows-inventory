import { AppearanceSettings } from "../components/Account.jsx";
import { Heading } from "../components/ui.jsx";
import { useWorkspace } from "../app/WorkspaceContext.jsx";
import { ReviewFiles } from "../components/ReviewFiles.jsx";

export function Settings() {
  const { appearance, changeAppearance, review } = useWorkspace();
  return (
    <>
      <Heading title="Settings" />
      <div className="pw-settings-grid">
        <AppearanceSettings value={appearance} onChange={changeAppearance} />
        <section className="pw-settings-section">
          <h2>Amsterdam inventory</h2>
          <ReviewFiles />
          {review && <p className="pw-definition">
            {review.session?.key ? "Amsterdam edits stay in this browser." : "Save a copy to keep Amsterdam edits."}
            {" "}Downloaded copies are unencrypted and don’t sync.
          </p>}
        </section>
      </div>
    </>
  );
}
