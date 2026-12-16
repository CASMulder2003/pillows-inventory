import { useState } from "react";
import { useWorkspace } from "../app/WorkspaceContext.jsx";
import { Button, Field, Heading, Select } from "../components/ui.jsx";

// The preview has no credential inputs or links to an identity provider.
const signInOptions = [
  {
    name: "Password", action: "Change password",
    description: "Sign in with an email address and password.",
    icon: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  },
  {
    name: "Passkeys", action: "Add passkey",
    description: "Use a fingerprint, face scan or device PIN.",
    icon: "M14 13a6 6 0 1 0-3-3l-8 8v3h4v-3h3v-2zM16 7h.5",
  },
  {
    name: "Authenticator app", action: "Set up app",
    description: "Verify sign-ins with a one-time code.",
    icon: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM9 11l2 2 4-4M11 18h2",
  },
  {
    name: "Microsoft work account", action: "Connect Microsoft",
    description: "Sign in with your organisation’s Microsoft account.",
    icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  },
];

function DemoAccess() {
  const { access, changeAccess } = useWorkspace();
  const [preview, setPreview] = useState(access);
  return (
    <details className="pw-demo-access">
      <summary>Preview another hotel access profile</summary>
      <div className="pw-actions">
        <Field label="Demo profile">
          <Select label="Demo profile" value={preview} onChange={setPreview}
            options={["Hotel team", "Assigned hotels", "Central oversight"].map((item) => [item, item])} />
        </Field>
        <Button onClick={() => changeAccess(preview)}>Open overview</Button>
      </div>
    </details>
  );
}

export function Account() {
  const { access, allowedHotels } = useWorkspace();
  return (
    <>
      <Heading title="Account" subtitle="Sample profile · Sign-in options are for preview only." />
      <div className="pw-settings-grid">
        <section className="pw-settings-section">
          <div className="pw-sectionbar">
            <h2>Personal details</h2>
            <Button disabled>Edit details</Button>
          </div>
          <div className="pw-profile-name">
            <span aria-hidden="true">AV</span>
            <div><strong>Alex Vermeer</strong><small>Hotel operations</small></div>
          </div>
          <dl className="pw-profile-details">
            <div><dt>Email address</dt><dd>alex.vermeer@example.com</dd></div>
            <div><dt>Access profile</dt><dd>{access}</dd></div>
            <div><dt>Hotels</dt><dd>{allowedHotels.map((hotel) => hotel.name).join(", ")}</dd></div>
          </dl>
          <DemoAccess />
        </section>
        <section className="pw-settings-section">
          <h2>Sign-in and security</h2>
          {signInOptions.map(({ name, action, description, icon }) => (
            <div key={name} className="pw-sign-in-option">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={icon} />
              </svg>
              <div><h3>{name}</h3><small>{description}</small></div>
              <Button disabled>{action}</Button>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
