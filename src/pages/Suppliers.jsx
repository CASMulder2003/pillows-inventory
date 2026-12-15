import { useState } from "react";
import { suppliers } from "../data/inventory.js";
import { Button, Empty, Field, Heading, Table } from "../components/ui.jsx";
import { ProductRecord } from "../components/records.jsx";
import { useWorkspace } from "../app/WorkspaceContext.jsx";

export function Website({ url }) {
  let link;
  try {
    link = new URL(url);
  } catch {
    return null;
  }
  if (link.protocol !== "https:" || link.username || link.password) return null;
  return <a className="pw-supplier-website" href={link.href} target="_blank" rel="noopener noreferrer">
    {link.hostname.replace(/^www[.]/, "")} ↗
  </a>;
}

// A listed supplier or manufacturer is not necessarily a confirmed ordering contact.
export function SupplierContact({ supplier }) {
  return (
    <div className="pw-contact">
      <h3>{supplier?.name || "Supplier not recorded"}</h3>
      {supplier && <Website url={supplier.website} />}
      {supplier?.contact && <p>{supplier.contact}</p>}
      {supplier?.email && <p>{supplier.email}</p>}
      {supplier?.phone && supplier.phone !== "Not recorded" && <p>Phone · {supplier.phone}</p>}
      {supplier?.orderNote && <p>{supplier.orderNote}</p>}
      {supplier?.hotelId && !supplier.contact && !supplier.email && !supplier.phone &&
        <p className="pw-muted">Ordering contact not recorded in the interior list.</p>}
    </div>
  );
}

export function Suppliers() {
  const { catalogueProducts, openProduct, route, visit } = useWorkspace();
  const [query, setQuery] = useState("");
  // A product can name a different supplier for the upholstery or another component.
  const linked = suppliers.map((supplier) => ({
    supplier,
    items: catalogueProducts.filter((p) => p.supplierId === supplier.id ||
      p.components?.some((part) => part.supplierId === supplier.id)),
  })).filter(({ items }) => items.length);
  if (route.page === "supplier") {
    const record = linked.find(({ supplier }) => supplier.id === route.id);
    if (!record) return <Empty title="Supplier unavailable" text="No linked products in this hotel." />;
    const { supplier, items } = record;
    return (
      <>
        <Heading title={supplier.name} subtitle={supplier.hotelId ? "Amsterdam · Interior list" : "Example supplier"} />
        <div className="pw-detail-grid">
          <section>
            <div className="pw-sectionbar"><h2>Linked products</h2><span>{items.length}</span></div>
            {items.map((p) => {
              const parts = p.components?.filter((part) => part.supplierId === supplier.id) || [];
              return <div className="pw-finish-line pw-supplier-product" key={p.id}>
                <ProductRecord id={p.id} onOpen={openProduct} />
                {parts.length > 0 && <small className="pw-muted">{parts.map((part) => part.name).join(", ")}</small>}
              </div>;
            })}
          </section>
          <SupplierContact supplier={supplier} />
        </div>
      </>
    );
  }
  const matches = linked.filter(({ supplier }) =>
    supplier.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.supplier.name.localeCompare(b.supplier.name, "en"));
  return (
    <>
      <Heading title="Suppliers" actions={
        <Field label="Find a supplier"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
      } />
      {matches.length ? <Table label="Supplier directory"
        head={["Supplier", { label: "Website", className: "optional" }, { label: "Products", className: "num" }]}>
        {matches.map(({ supplier, items }) => (
          <tr key={supplier.id}>
            <td><Button link onClick={() => visit({ page: "supplier", id: supplier.id })}>{supplier.name}</Button>
              {!supplier.hotelId && <small className="pw-muted"> · Example</small>}</td>
            <td className="optional">{supplier.website ? <Website url={supplier.website} /> : "—"}</td>
            <td className="num">{items.length}</td>
          </tr>
        ))}
      </Table> : <Empty title="No matching suppliers" text="Try another supplier name." clear={() => setQuery("")} />}
    </>
  );
}
