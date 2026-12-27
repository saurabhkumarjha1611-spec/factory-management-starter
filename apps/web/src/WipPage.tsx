import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownToLine, ArrowUpFromLine, Plus, RefreshCw, Search, Truck, X, AlertTriangle, CheckCircle2 } from "lucide-react";
import { apiFetch } from "./api";

type Party = { id: string; code: string; name: string; phone?: string | null };
type Product = { id: string; code: string; name: string; unit: string };
type Balance = { partyId: string; partyName: string; productId: string; productCode: string; productName: string; unit: string; sent: number; received: number; rejected: number; rejectedReturned: number; pendingRejected: number; goodOutside: number; balance: number };
type Movement = { id: string; type: "SEND" | "RECEIVE" | "REJECT" | "REJECT_RETURN"; quantity: string | number; transactionDate: string; challanNo?: string | null; referenceNo?: string | null; notes?: string | null; party: Party; product: Product };
type Summary = { parties: Party[]; products: Product[]; balances: Balance[]; totalsByUnit: Record<string, { sent: number; received: number; rejected: number; rejectedReturned: number; pendingRejected: number; goodOutside: number; balance: number }>; recent: Movement[] };

const emptySummary: Summary = { parties: [], products: [], balances: [], totalsByUnit: {}, recent: [] };
const number = (n: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n);
const dateText = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function WipPage({ onBack }: { onBack: () => void }) {
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [showMovement, setShowMovement] = useState(false);
  const [showParty, setShowParty] = useState(false);
  const [showProduct, setShowProduct] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await apiFetch(`/api/wip/summary`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load WIP data.");
      setSummary(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not connect to the WIP service."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const totalLabel = (key: "sent" | "received" | "rejected" | "pendingRejected" | "balance") => { const entries = Object.entries(summary.totalsByUnit); return entries.length ? entries.map(([unit, values]) => `${number(values[key])} ${unit}`).join(" · ") : "0"; };
  const filtered = useMemo(() => summary.balances.filter(row => `${row.partyName} ${row.productName} ${row.productCode}`.toLowerCase().includes(query.toLowerCase())), [summary.balances, query]);

  async function saveParty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await apiFetch(`/api/wip/parties`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: form.get("code"), name: form.get("name"), contact: form.get("contact"), phone: form.get("phone"), address: form.get("address") }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error?.formErrors?.[0] || data.error || "Could not save party.");
      setNotice("Finishing party added successfully."); setShowParty(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save party."); }
    finally { setSaving(false); }
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await apiFetch(`/api/products`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: form.get("code"), name: form.get("name"), unit: form.get("unit"), description: form.get("description") }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error?.formErrors?.[0] || data.error || "Could not save product.");
      setNotice("Product added successfully."); setShowProduct(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save product."); }
    finally { setSaving(false); }
  }

  async function saveMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    const form = new FormData(event.currentTarget);
    const date = String(form.get("transactionDate"));
    try {
      const response = await apiFetch(`/api/wip/transactions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partyId: form.get("partyId"), productId: form.get("productId"), type: form.get("type"), quantity: form.get("quantity"), transactionDate: date ? new Date(`${date}T12:00:00`).toISOString() : undefined, challanNo: form.get("challanNo"), referenceNo: form.get("referenceNo"), notes: form.get("notes") }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error?.formErrors?.[0] || data.error || "Could not save WIP entry.");
      setNotice(`${String(form.get("type")).toLowerCase()} entry saved successfully.`); setShowMovement(false); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save WIP entry."); }
    finally { setSaving(false); }
  }

  return <div className="wip-page">
    <div className="wip-heading"><div><button className="back-link" onClick={onBack}>← Back to dashboard</button><p className="eyebrow">OUTSIDE PROCESSING / SUBCONTRACT</p><h1>WIP Management</h1><p className="muted">Track material sent out, accepted receipts, rejected material still outside and rejected returns to factory.</p></div><div className="wip-actions"><button className="secondary-btn" onClick={() => { setNotice(""); setShowProduct(true); }}><Plus size={16}/> Add product</button><button className="secondary-btn" onClick={() => { setNotice(""); setShowParty(true); }}><Plus size={16}/> Add party</button><button className="primary-btn" onClick={() => { setNotice(""); setShowMovement(true); }}><Plus size={16}/> New WIP entry</button></div></div>
    {notice && <div className="wip-notice"><CheckCircle2 size={16}/>{notice}<button onClick={() => setNotice("")}><X size={14}/></button></div>}
    {error && <div className="wip-error"><AlertTriangle size={16}/>{error}<button onClick={() => setError("")}><X size={14}/></button></div>}
    <div className="wip-stats">
      <WipStat title="Total sent" value={totalLabel("sent")} unit="By product unit" icon={<ArrowUpFromLine/>} tone="blue"/>
      <WipStat title="Total received" value={totalLabel("received")} unit="By product unit" icon={<ArrowDownToLine/>} tone="green"/>
      <WipStat title="Rejected at party" value={totalLabel("rejected")} unit="Identified as rejected" icon={<AlertTriangle/>} tone="red"/>
      <WipStat title="Rejected still outside" value={totalLabel("pendingRejected")} unit="Awaiting physical return" icon={<Truck/>} tone="amber"/>
    </div>
    <section className="wip-panel"><div className="wip-panel-head"><div><h2>Party-wise outstanding</h2><p className="muted">Rejected material remains in outside balance until a rejected-return entry is recorded.</p></div><button className="icon-refresh" onClick={() => void load()} title="Refresh"><RefreshCw size={16}/></button></div>
      <div className="wip-toolbar"><div className="search-box"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search party, product or code..."/></div><span className="row-count">{filtered.length} balance rows</span></div>
      <div className="table-wrap"><table className="wip-table"><thead><tr><th>Finishing party</th><th>Product</th><th>Sent</th><th>Accepted in</th><th>Rejected</th><th>Rejected returned</th><th>Rejected outside</th><th>Total outside</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={8} className="table-empty">Loading WIP register…</td></tr> : filtered.length === 0 ? <tr><td colSpan={8} className="table-empty">No WIP movements found. Add a party and record your first material movement.</td></tr> : filtered.map(row => <tr key={`${row.partyId}-${row.productId}`}><td><b>{row.partyName}</b></td><td><span className="product-code">{row.productCode}</span>{row.productName}</td><td>{number(row.sent)} {row.unit}</td><td className="positive">{number(row.received)}</td><td className="negative">{number(row.rejected)}</td><td>{number(row.rejectedReturned)} {row.unit}</td><td className="negative">{number(row.pendingRejected)} {row.unit}</td><td><span className={row.balance > 0 ? "balance-pill" : "balance-pill zero"}>{number(row.balance)} {row.unit}</span></td></tr>)}
      </tbody></table></div>
    </section>
    <section className="wip-panel"><div className="wip-panel-head"><div><h2>Recent WIP transactions</h2><p className="muted">Latest sent, accepted receipt, rejection and rejected-return entries.</p></div><span className="tag">Latest 10</span></div><div className="table-wrap"><table className="wip-table"><thead><tr><th>Date</th><th>Movement</th><th>Party</th><th>Product</th><th>Quantity</th><th>Challan / Ref.</th></tr></thead><tbody>
      {summary.recent.length === 0 ? <tr><td colSpan={6} className="table-empty">No transactions recorded yet.</td></tr> : summary.recent.map(m => <tr key={m.id}><td>{dateText(m.transactionDate)}</td><td><MovementBadge type={m.type}/></td><td>{m.party.name}</td><td>{m.product.code} · {m.product.name}</td><td><b>{number(Number(m.quantity))} {m.product.unit}</b></td><td>{m.challanNo || m.referenceNo || "—"}</td></tr>)}
      </tbody></table></div></section>
    <p className="wip-footnote"><Activity size={14}/> Total outside = Sent − Accepted received − Rejected returned. Rejection only classifies material; it does not reduce outside balance until the rejected material physically returns.</p>

    {showProduct && <Modal title="Add product" onClose={() => setShowProduct(false)}><form className="wip-form" onSubmit={saveProduct}><div className="form-grid"><Field label="Product code *"><input name="code" required placeholder="e.g. PRD-001"/></Field><Field label="Product name *"><input name="name" required placeholder="Product name"/></Field><Field label="Unit *"><select name="unit" defaultValue="pcs"><option value="pcs">pcs</option><option value="kg">kg</option><option value="set">set</option><option value="meter">meter</option><option value="box">box</option></select></Field><Field label="Description"><input name="description" placeholder="Optional description"/></Field></div><div className="modal-actions"><button type="button" className="secondary-btn" onClick={() => setShowProduct(false)}>Cancel</button><button className="primary-btn" disabled={saving}>{saving ? "Saving…" : "Save product"}</button></div></form></Modal>}
    {showParty && <Modal title="Add finishing party" onClose={() => setShowParty(false)}><form className="wip-form" onSubmit={saveParty}><div className="form-grid"><Field label="Party code *"><input name="code" required placeholder="e.g. FIN-001"/></Field><Field label="Party name *"><input name="name" required placeholder="Finishing party name"/></Field><Field label="Contact person"><input name="contact" placeholder="Contact name"/></Field><Field label="Phone"><input name="phone" placeholder="Phone number"/></Field><Field label="Address" wide><input name="address" placeholder="Party address"/></Field></div><div className="modal-actions"><button type="button" className="secondary-btn" onClick={() => setShowParty(false)}>Cancel</button><button className="primary-btn" disabled={saving}>{saving ? "Saving…" : "Save party"}</button></div></form></Modal>}
    {showMovement && <Modal title="New WIP movement" onClose={() => setShowMovement(false)}><form className="wip-form" onSubmit={saveMovement}><div className="form-grid"><Field label="Movement type *"><select name="type" defaultValue="SEND"><option value="SEND">Material sent</option><option value="RECEIVE">Material received</option><option value="REJECT">Rejected by party (still outside)</option><option value="REJECT_RETURN">Rejected material returned to factory</option></select></Field><Field label="Transaction date *"><input name="transactionDate" type="date" required defaultValue={new Date().toISOString().slice(0,10)}/></Field><Field label="Finishing party *"><select name="partyId" required defaultValue=""><option value="" disabled>Select party</option>{summary.parties.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></Field><Field label="Product *"><select name="productId" required defaultValue=""><option value="" disabled>Select product</option>{summary.products.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></Field><Field label="Quantity *"><input name="quantity" type="number" min="0.001" step="0.001" required placeholder="Enter quantity"/></Field><Field label="Challan number"><input name="challanNo" placeholder="Challan no."/></Field><Field label="Reference / job number"><input name="referenceNo" placeholder="Job or reference no."/></Field><Field label="Remarks"><input name="notes" placeholder="Optional remarks"/></Field></div>{summary.parties.length === 0 && <p className="form-hint">Add a finishing party first. You can close this form and use “Add party”.</p>}{summary.products.length === 0 && <p className="form-hint">No active products found. Add products from the Products module first.</p>}<div className="modal-actions"><button type="button" className="secondary-btn" onClick={() => setShowMovement(false)}>Cancel</button><button className="primary-btn" disabled={saving || !summary.parties.length || !summary.products.length}>{saving ? "Saving…" : "Save movement"}</button></div></form></Modal>}
  </div>;
}

function WipStat({ title, value, unit, icon, tone }: { title:string; value:string; unit:string; icon:React.ReactNode; tone:string }) { return <div className="wip-stat"><div className="wip-stat-top">{title}<span className={`wip-stat-icon ${tone}`}>{icon}</span></div><strong>{value}</strong><small>{unit}</small></div>; }
function MovementBadge({ type }: { type: Movement["type"] }) { const label = type === "SEND" ? "Sent" : type === "RECEIVE" ? "Accepted received" : type === "REJECT" ? "Rejected outside" : "Rejected returned"; return <span className={`movement-badge ${type.toLowerCase()}`}>{label}</span>; }
function Modal({ title, onClose, children }: { title:string; onClose:()=>void; children:React.ReactNode }) { return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="wip-modal"><div className="modal-head"><h2>{title}</h2><button onClick={onClose} aria-label="Close"><X size={18}/></button></div>{children}</div></div>; }
function Field({ label, wide, children }: { label:string; wide?:boolean; children:React.ReactNode }) { return <label className={wide ? "form-field wide" : "form-field"}><span>{label}</span>{children}</label>; }
