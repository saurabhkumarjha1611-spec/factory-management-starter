import DiscussDocumentButton from './DiscussDocumentButton';
import MovementRegister from "./MovementRegister";
import MaterialIssueRegister from "./MaterialIssueRegister";
import UnifiedInventoryReport from "./UnifiedInventoryReport";
// import { FormEvent, useEffect, useMemo, useState } from "react";
// import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, PackagePlus, RefreshCw, Warehouse } from "lucide-react";
// // type Material = { id:string; code:string; name:string; baseUnit:string; minimumStock:string; stock:number; category?:{name:string}|null; unitConversions:{unitName:string;factorToBase:string}[] };
// type Supplier = {id:string;code:string;name:string;materialsSupplied?: string | null;}; type Store = {id:string;code:string;name:string;location?: string | null;}; type Movement = {id:string;type:string;quantityBase:string;unit:string;referenceNo?:string|null;notes?:string|null;createdAt:string;material:Material;warehouse:Store};
// const emptyMaterial = {code:"",name:"",category:"",baseUnit:"kg",minimumStock:"0",extraUnits:""};
// export default function InventoryPage({onBack}:{onBack:()=>void}) {
//  const [tab,setTab]=useState("Overview"),[materials,setMaterials]=useState<Material[]>([]),[suppliers,setSuppliers]=useState<Supplier[]>([]),[warehouses,setWarehouses]=useState<Store[]>([]),[movements,setMovements]=useState<Movement[]>([]),[pendingQC,setPendingQC]=useState<any[]>([]),[qcValues,setQcValues]=useState<Record<string,{accepted:string;rejected:string}>>({}),[summary,setSummary]=useState<any>({}),[notice,setNotice]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
//  const [material,setMaterial]=useState(emptyMaterial),[supplier,setSupplier]=useState({code:"",name:"",contact:"",phone:"",email:""}),[warehouse,setWarehouse]=useState({code:"",name:"",location:""});
//  const [grn,setGrn]=useState({grnNumber:"",supplierId:"",invoiceNo:"",materialId:"",warehouseId:"",quantity:"",purchaseUnit:"",accepted:"",rejected:"",pending:""});
//  const [issue,setIssue]=useState({issueNumber:"",issueTo:"Production",purpose:"",materialId:"",warehouseId:"",quantity:""});
//  const [adjust,setAdjust]=useState({materialId:"",warehouseId:"",direction:"IN",quantity:"",reason:"",referenceNo:""});
//  const selectedMaterial=useMemo(()=>materials.find(m=>m.id===grn.materialId),[materials,grn.materialId]);
//  async function request(path:string,options?:RequestInit){const r=await fetch(`${API}/api/inventory${path}`,{...options,headers:{"Content-Type":"application/json",...(options?.headers||{})}});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||"Request failed");return data;}
//  async function load(){try{const [m,s,w,l,sum,q]=await Promise.all([request("/materials"),request("/suppliers"),request("/warehouses"),request("/stock-ledger"),request("/summary"),request("/pending-inspection")]);setMaterials(m);setSuppliers(s);setWarehouses(w);setMovements(l);setSummary(sum);setPendingQC(q);setError("");}catch(e:any){setError(e.message||"Could not load inventory data.");}}
//  useEffect(()=>{load();},[]);
//  async function submit(e:FormEvent,fn:()=>Promise<any>){e.preventDefault();setBusy(true);setNotice("");setError("");try{await fn();setNotice("Saved successfully.");await load();}catch(err:any){setError(err.message||"Could not save.");}finally{setBusy(false);}}
//  const sections=[{id:"Materials",title:"Raw Material Master",description:"Create and manage rubber, chemicals, fillers and oils.",count:materials.length,icon:"📦"},{id:"Vendors",title:"Vendors",description:"Manage suppliers and vendor contact details.",count:suppliers.length,icon:"🚚"},{id:"Warehouses",title:"Warehouses",description:"Manage multiple physical storage locations.",count:warehouses.length,icon:"🏭"},{id:"Goods Receipt",title:"Goods Receipt",description:"Record incoming material and supplier invoices.",count:null,icon:"📥"},{id:"Pending QC",title:"Pending QC",description:"Inspect received material before it enters available stock.",count:pendingQC.length,icon:"🔎"},{id:"Material Issue",title:"Material Issue",description:"Issue approved material to production.",count:null,icon:"📤"},{id:"Stock Adjustment",title:"Stock Adjustment",description:"Record approved stock corrections.",count:null,icon:"🧾"},{id:"Stock Ledger",title:"Stock Ledger",description:"Review every posted inventory movement.",count:movements.length,icon:"📚"}];
//  return <section className="inventory-page">
//   <button className="back-link" onClick={onBack}>← Back to dashboard</button>
//   <div className="inventory-heading"><div><p className="eyebrow">INVENTORY / WAREHOUSE</p><h1>Inventory & Warehouse</h1><p className="muted">Manage raw materials, multiple units, goods receipts, issues and stock movements.</p></div><button className="secondary-btn" onClick={load}><RefreshCw size={15}/> Refresh</button></div>
//   {notice&&<div className="inventory-notice">✓ {notice}<button onClick={()=>setNotice("")}>×</button></div>}{error&&<div className="inventory-error"><AlertTriangle size={15}/>{error}<button onClick={()=>setError("")}>×</button></div>}
  
//   {tab==="Overview"&&<>
//    <div className="inventory-stats"><div><span>Active materials</span><b>{summary.materialCount??0}</b></div><button type="button" className="inventory-stat-link" onClick={()=>setTab("Vendors")}><span>Vendors</span><b>{summary.supplierCount??0}</b><small>Manage vendors →</small></button><button type="button" className="inventory-stat-link" onClick={()=>setTab("Warehouses")}><span>Warehouses</span><b>{summary.warehouseCount??0}</b><small>Manage locations →</small></button><div className="low"><span>At / below minimum stock</span><b>{summary.lowStockCount??0}</b></div></div>
//    <div className="inventory-section-grid">{sections.map(item=><button type="button" key={item.id} className="inventory-section-card" onClick={()=>setTab(item.id)}><span className="inventory-section-icon">{item.icon}</span><span className="inventory-section-copy"><b>{item.title}</b><small>{item.description}</small></span>{item.count!==null&&<strong>{item.count}</strong>}<span className="inventory-section-arrow">→</span></button>)}</div>
//    <div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Inventory stock — linked materials</h2><p>All-warehouse balances in inventory base units. Items without a legacy material link are not included in this view.</p></div><button className="primary-btn" onClick={()=>setTab("Materials")}><PackagePlus size={15}/> Add material</button></div><MaterialTable materials={materials}/></div>
//    <div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Recent stock movements</h2><p>Latest inward, issue, return and adjustment transactions.</p></div><button className="secondary-btn" onClick={()=>setTab("Stock Ledger")}>Full ledger</button></div><MovementTable rows={movements.slice(0,8)}/></div>
//   </>}
//   {tab==="Materials"&&<div className="inventory-panel"><h2>Material Master</h2><p className="muted">Select a base unit. Add purchase pack units with their conversion into the base unit.</p><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request("/materials",{method:"POST",body:JSON.stringify({code:material.code,name:material.name,category:material.category,baseUnit:material.baseUnit,minimumStock:material.minimumStock,conversions:material.extraUnits.split(",").map((item:string)=>item.trim()).filter(Boolean).map((item:string)=>{const [unitName,factorToBase]=item.split("=").map((v:string)=>v.trim());return {unitName,factorToBase:Number(factorToBase)};})})});setMaterial(emptyMaterial);})}>
//    <Field label="Material code"><input required value={material.code} onChange={e=>setMaterial({...material,code:e.target.value})}/></Field><Field label="Material name"><input required value={material.name} onChange={e=>setMaterial({...material,name:e.target.value})}/></Field><Field label="Category"><input placeholder="Rubber / Chemical / Filler / Oil" value={material.category} onChange={e=>setMaterial({...material,category:e.target.value})}/></Field><Field label="Base stock unit"><select value={material.baseUnit} onChange={e=>setMaterial({...material,baseUnit:e.target.value})}>{["kg","g","litre","ml","pcs","bag","drum","box","meter"].map(u=><option key={u}>{u}</option>)}</select></Field><Field label="Minimum stock (base unit)"><input type="number" min="0" step="0.0001" value={material.minimumStock} onChange={e=>setMaterial({...material,minimumStock:e.target.value})}/></Field><Field label="Additional units and conversion (optional)"><input placeholder="bag=25, drum=200" value={material.extraUnits} onChange={e=>setMaterial({...material,extraUnits:e.target.value})}/></Field><div className="form-actions"><button className="primary-btn" disabled={busy}>Save material</button></div>
//   </form><h2 className="subheading">Material list</h2><MaterialTable materials={materials}/></div>}
//   {tab==="Vendors"&&<div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Vendor Management</h2><p>Maintain suppliers and vendor contact details.</p></div><button className="secondary-btn" onClick={()=>setTab("Overview")}>Back to inventory</button></div><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request("/suppliers",{method:"POST",body:JSON.stringify(supplier)});setSupplier({code:"",name:"",contact:"",phone:"",email:""});})}><Field label="Vendor code"><input required value={supplier.code} onChange={e=>setSupplier({...supplier,code:e.target.value})}/></Field><Field label="Vendor name"><input required value={supplier.name} onChange={e=>setSupplier({...supplier,name:e.target.value})}/></Field><Field label="Contact person"><input value={supplier.contact} onChange={e=>setSupplier({...supplier,contact:e.target.value})}/></Field><Field label="Phone"><input value={supplier.phone} onChange={e=>setSupplier({...supplier,phone:e.target.value})}/></Field><Field label="Email"><input value={supplier.email} onChange={e=>setSupplier({...supplier,email:e.target.value})}/></Field><div className="form-actions"><button className="primary-btn" disabled={busy}>Save vendor</button></div></form><h3 className="subheading">Registered vendors ({suppliers.length})</h3>{suppliers.map(s=><div className="simple-row" key={s.id}><b>{s.name}</b><small>{s.code}</small></div>)}{!suppliers.length&&<div className="inventory-empty">No vendors added yet.</div>}</div>}
//   {tab==="Warehouses"&&<div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Warehouse Management</h2><p>Create and manage multiple storage locations. Each warehouse is tracked separately in the stock ledger.</p></div><button className="secondary-btn" onClick={()=>setTab("Overview")}>Back to inventory</button></div><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request("/warehouses",{method:"POST",body:JSON.stringify(warehouse)});setWarehouse({code:"",name:"",location:""});})}><Field label="Warehouse code"><input required value={warehouse.code} onChange={e=>setWarehouse({...warehouse,code:e.target.value})}/></Field><Field label="Warehouse name"><input required value={warehouse.name} onChange={e=>setWarehouse({...warehouse,name:e.target.value})}/></Field><Field label="Location / description"><input value={warehouse.location} onChange={e=>setWarehouse({...warehouse,location:e.target.value})}/></Field><div className="form-actions"><button className="primary-btn" disabled={busy}>Add warehouse</button></div></form><h3 className="subheading">Registered warehouses ({warehouses.length})</h3><div className="inventory-warehouse-grid">{warehouses.map(w=><div className="inventory-warehouse-card" key={w.id}><span className="inventory-section-icon">🏭</span><b>{w.name}</b><small>{w.code}</small><small>{w.location||"Location not specified"}</small><span className="stock-ok">Active</span></div>)}</div>{!warehouses.length&&<div className="inventory-empty">No warehouses added yet.</div>}</div>}
//   {tab==="Goods Receipt"&&<div className="inventory-panel"><h2>Goods Receipt Note (GRN)</h2><p className="muted">Select whether QC is required. Every GRN requires independent approval; stock posts only after approval.</p><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request("/grn",{method:"POST",body:JSON.stringify({grnNumber:grn.grnNumber,supplierId:grn.supplierId,invoiceNo:grn.invoiceNo,lines:[{materialId:grn.materialId,warehouseId:grn.warehouseId,quantity:grn.quantity,purchaseUnit:grn.purchaseUnit,acceptedQuantity:grn.accepted||0,rejectedQuantity:grn.rejected||0,pendingQuantity:grn.pending||0}]})});setGrn({...grn,grnNumber:"",invoiceNo:"",quantity:"",accepted:"",rejected:"",pending:""});})}><Field label="GRN number"><input required value={grn.grnNumber} onChange={e=>setGrn({...grn,grnNumber:e.target.value})}/></Field><Field label="Vendor"><select required value={grn.supplierId} onChange={e=>setGrn({...grn,supplierId:e.target.value})}><option value="">Select vendor</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><Field label="Invoice number"><input value={grn.invoiceNo} onChange={e=>setGrn({...grn,invoiceNo:e.target.value})}/></Field><Field label="Material"><select required value={grn.materialId} onChange={e=>{const m=materials.find(x=>x.id===e.target.value);setGrn({...grn,materialId:e.target.value,purchaseUnit:m?.baseUnit||""});}}><option value="">Select material</option>{materials.map(m=><option key={m.id} value={m.id}>{m.code} · {m.name}</option>)}</select></Field><Field label="Warehouse"><select required value={grn.warehouseId} onChange={e=>setGrn({...grn,warehouseId:e.target.value})}><option value="">Select warehouse</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field><Field label="Purchase unit"><select required value={grn.purchaseUnit} onChange={e=>setGrn({...grn,purchaseUnit:e.target.value})}><option value="">Select unit</option>{selectedMaterial?.unitConversions.map(c=><option key={c.unitName}>{c.unitName}</option>)}</select></Field><Field label="Received quantity"><input required type="number" min="0.0001" step="any" value={grn.quantity} onChange={e=>setGrn({...grn,quantity:e.target.value})}/></Field><Field label="Accepted quantity (purchase unit)"><input type="number" min="0" step="any" value={grn.accepted} onChange={e=>setGrn({...grn,accepted:e.target.value})}/></Field><Field label="Rejected quantity"><input type="number" min="0" step="any" value={grn.rejected} onChange={e=>setGrn({...grn,rejected:e.target.value})}/></Field><Field label="Pending inspection quantity"><input type="number" min="0" step="any" value={grn.pending} onChange={e=>setGrn({...grn,pending:e.target.value})}/></Field><div className="form-actions"><button className="primary-btn" disabled={busy||!warehouses.length||!suppliers.length||!grnItems.some(i=>i.active&&i.purchaseItem&&i.inventoryItem&&i.legacyRawMaterialId)}>Save GRN for review</button></div></form></div>}
//   {tab==="Pending QC"&&<div className="inventory-panel"><h2>Pending incoming inspection</h2><p className="muted">QC updates accepted and rejected quantities. Stock remains unavailable until independent approval. Enter quantities in the material base unit.</p>{pendingQC.map((line:any)=><form key={line.id} className="qc-row" onSubmit={e=>submit(e,async()=>{const v=qcValues[line.id]||{accepted:"",rejected:""};await request(`/quality-inspection/${line.id}`,{method:"POST",body:JSON.stringify({acceptedBaseQty:v.accepted||0,rejectedBaseQty:v.rejected||0})});setQcValues({...qcValues,[line.id]:{accepted:"",rejected:""}});})}><div className="qc-info"><b>{line.material.name}</b><small>{line.receipt.grnNumber} · {line.receipt.supplier.name} · {line.warehouse.name}</small><span>Pending: {line.pendingBaseQty} {line.material.baseUnit}</span></div><Field label="Accepted (base unit)"><input type="number" min="0" step="any" value={qcValues[line.id]?.accepted||""} onChange={e=>setQcValues({...qcValues,[line.id]:{...(qcValues[line.id]||{accepted:"",rejected:""}),accepted:e.target.value}})}/></Field><Field label="Rejected (base unit)"><input type="number" min="0" step="any" value={qcValues[line.id]?.rejected||""} onChange={e=>setQcValues({...qcValues,[line.id]:{...(qcValues[line.id]||{accepted:"",rejected:""}),rejected:e.target.value}})}/></Field><button className="primary-btn" disabled={busy}>Save inspection</button></form>)}{!pendingQC.length&&<div className="inventory-empty">No pending incoming inspections.</div>}</div>}
//   {tab==="Material Issue"&&<div className="inventory-panel"><h2>Issue material to production</h2><p className="muted">Enter issue quantity in the material's base unit. The system checks available stock before posting.</p><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request("/issues",{method:"POST",body:JSON.stringify({issueNumber:issue.issueNumber,issueTo:issue.issueTo,purpose:issue.purpose,lines:[{materialId:issue.materialId,warehouseId:issue.warehouseId,quantityBase:issue.quantity}]})});setIssue({...issue,issueNumber:"",quantity:"",purpose:""});})}><Field label="Issue voucher number"><input required value={issue.issueNumber} onChange={e=>setIssue({...issue,issueNumber:e.target.value})}/></Field><Field label="Issued to"><input required value={issue.issueTo} onChange={e=>setIssue({...issue,issueTo:e.target.value})}/></Field><Field label="Purpose / batch"><input value={issue.purpose} onChange={e=>setIssue({...issue,purpose:e.target.value})}/></Field><Field label="Material"><select required value={issue.materialId} onChange={e=>setIssue({...issue,materialId:e.target.value})}><option value="">Select material</option>{materials.map(m=><option key={m.id} value={m.id}>{m.name} · {m.stock} {m.baseUnit} available</option>)}</select></Field><Field label="Warehouse"><select required value={issue.warehouseId} onChange={e=>setIssue({...issue,warehouseId:e.target.value})}><option value="">Select warehouse</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field><Field label="Quantity (base unit)"><input required type="number" min="0.0001" step="any" value={issue.quantity} onChange={e=>setIssue({...issue,quantity:e.target.value})}/></Field><div className="form-actions"><button className="primary-btn" disabled={busy}>Post material issue</button></div></form></div>}
//   {tab==="Stock Adjustment"&&<div className="inventory-panel"><h2>Stock adjustment</h2><p className="muted">Use only for approved physical stock corrections. Enter the reason for audit traceability.</p><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request("/adjustments",{method:"POST",body:JSON.stringify({materialId:adjust.materialId,warehouseId:adjust.warehouseId,direction:adjust.direction,quantityBase:adjust.quantity,reason:adjust.reason,referenceNo:adjust.referenceNo})});setAdjust({...adjust,quantity:"",reason:"",referenceNo:""});})}><Field label="Material"><select required value={adjust.materialId} onChange={e=>setAdjust({...adjust,materialId:e.target.value})}><option value="">Select material</option>{materials.map(m=><option key={m.id} value={m.id}>{m.name} · {m.stock} {m.baseUnit}</option>)}</select></Field><Field label="Warehouse"><select required value={adjust.warehouseId} onChange={e=>setAdjust({...adjust,warehouseId:e.target.value})}><option value="">Select warehouse</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field><Field label="Adjustment direction"><select value={adjust.direction} onChange={e=>setAdjust({...adjust,direction:e.target.value})}><option value="IN">Increase stock</option><option value="OUT">Decrease stock</option></select></Field><Field label="Quantity (base unit)"><input required type="number" min="0.0001" step="any" value={adjust.quantity} onChange={e=>setAdjust({...adjust,quantity:e.target.value})}/></Field><Field label="Reason"><input required value={adjust.reason} onChange={e=>setAdjust({...adjust,reason:e.target.value})} placeholder="Physical count difference / damage"/></Field><Field label="Reference number"><input value={adjust.referenceNo} onChange={e=>setAdjust({...adjust,referenceNo:e.target.value})}/></Field><div className="form-actions"><button className="primary-btn" disabled={busy}>Post adjustment</button></div></form></div>}
//   {tab==="Stock Ledger"&&<div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Stock Ledger</h2><p>Every posted movement is retained for traceability.</p></div></div><MovementTable rows={movements}/></div>}
//  </section>;
// }
// function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="inventory-field"><span>{label}</span>{children}</label>}
// function MaterialTable({materials}:{materials:Material[]}){return <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Code</th><th>Material</th><th>Category</th><th>Stock</th><th>Base unit</th><th>Minimum</th><th>Status</th></tr></thead><tbody>{materials.map(m=><tr key={m.id}><td>{m.code}</td><td><b>{m.name}</b></td><td>{m.category?.name||"—"}</td><td><b>{Number(m.stock).toLocaleString(undefined,{maximumFractionDigits:6})}</b></td><td>{m.baseUnit}</td><td>{m.minimumStock}</td><td><span className={Number(m.stock)<=Number(m.minimumStock)?"stock-low":"stock-ok"}>{Number(m.stock)<=Number(m.minimumStock)?"Low stock":"In stock"}</span></td></tr>)}{!materials.length&&<tr><td colSpan={7} className="inventory-empty">No raw materials added yet.</td></tr>}</tbody></table></div>}
// function MovementTable({rows}:{rows:Movement[]}){return <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Date</th><th>Movement</th><th>Material</th><th>Warehouse</th><th>Quantity</th><th>Reference</th></tr></thead><tbody>{rows.map(m=><tr key={m.id}><td>{new Date(m.createdAt).toLocaleDateString()}</td><td>{m.type.replace(/_/g, " ")}</td><td>{m.item?.name || m.material?.name || "Unmapped item"}</td><td>{m.warehouse?.name}</td><td>{m.quantityBase} {m.unit}</td><td>{m.referenceNo||"—"}</td></tr>)}{!rows.length&&<tr><td colSpan={6} className="inventory-empty">No stock movements recorded yet.</td></tr>}</tbody></table></div>}


import { FormEvent, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, PackagePlus, RefreshCw } from "lucide-react";
import { apiFetch } from "./api";


type UnitConversion = { unitName: string; factorToBase: string };
type Supplier = {
  id: string; code: string; name: string; contact?: string | null;
  phone?: string | null; email?: string | null; address?: string | null;
  materialsSupplied?: string | null; active?: boolean;
};
type Store = { id: string; code: string; name: string; location?: string | null; active?: boolean };
type Material = {
  id: string; code: string; name: string; baseUnit: string; minimumStock: string;
  stock: number; supplierId?: string | null; supplier?: Supplier | null;
  category?: { name: string } | null; unitConversions: UnitConversion[]; active?: boolean;
};
type Movement = {
  id: string; type: string; quantityBase: string; unit: string;
  referenceNo?: string | null; notes?: string | null; createdAt: string;
  material: Material | null; item?: {name:string} | null; warehouse: Store;
};
type QCLine = any;

export const inventoryPages = ["Overview","Materials","Create Material","Vendors","Create Vendor","Warehouses","Create Warehouse","Goods Receipts","Create Goods Receipt","Material Issues","Create Material Issue","Material Returns","Create Material Return","Stock Adjustments","Create Stock Adjustment","GRN Approvals","Pending QC","Issue Approvals","Inventory Stock","Stock Ledger","Batch Expiry Dashboard","Batch Expiry Register","Expiring Soon","Expired Stock Register","FEFO Allocation","FEFO Override History"];
const inventoryCreateLists: Record<string,string> = {"Create Material":"Materials","Create Vendor":"Vendors","Create Warehouse":"Warehouses","Create Goods Receipt":"Goods Receipts","Create Material Issue":"Material Issues","Create Material Return":"Material Returns","Create Stock Adjustment":"Stock Adjustments"};

const emptyMaterial = {
  code: "", name: "", category: "", baseUnit: "kg", minimumStock: "0",
  extraUnits: "", supplierId: ""
};
const emptySupplier = {
  code: "", name: "", contact: "", phone: "", email: "", address: "", materialsSupplied: ""
};
const emptyWarehouse = { code: "", name: "", location: "" };

export default function InventoryPage({ onBack, tab, setTab, initialDocumentId }: { onBack: () => void; tab: string; setTab: (tab: string) => void; initialDocumentId?:string }) {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [grnItems, setGrnItems] = useState<{id:string;code:string;name:string;legacyRawMaterialId:string|null;kind?:string;active:boolean;purchaseItem:boolean;inventoryItem:boolean;purchaseUom:string|null;inventoryUom:string;trackingMethod:"NONE"|"BATCH"|"SERIAL";shelfLifePolicy?:{enabled?:boolean;duration?:number;unit?:string};uoms:{unitName:string;factorToBase:string}[]}[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Store[]>([]);
  const [returnNotes,setReturnNotes]=useState("");
  const [movements, setMovements] = useState<Movement[]>([]);
  const [pendingQC, setPendingQC] = useState<QCLine[]>([]);
  const [receipts,setReceipts] = useState<any[]>([]);
  const [grnFilter,setGrnFilter] = useState({search:"",vendor:"",warehouse:"",status:"",from:"",to:""});
  const [grnPage,setGrnPage] = useState(0);
  const [revisionEdit,setRevisionEdit]=useState<{id:string;invoiceNo:string;notes:string;reason:string;effectiveAt:string}|null>(null);
  const [viewGrn,setViewGrn] = useState<string|null>(initialDocumentId||null);
  const [linkedGrn,setLinkedGrn]=useState<any>(null);
  const filteredGrns = receipts.filter(r => {
    const f=grnFilter, date=String(r.receivedAt||"").slice(0,10);
    return (!f.vendor||r.supplierId===f.vendor)&&(!f.status||r.status===f.status)&&(!f.from||date>=f.from)&&(!f.to||date<=f.to)&&(!f.warehouse||r.lines.some((l:any)=>l.warehouseId===f.warehouse))&&[r.grnNumber,r.invoiceNo,r.supplier?.name,...r.lines.flatMap((l:any)=>[l.material?.code,l.material?.name])].join(" ").toLowerCase().includes(f.search.toLowerCase());
  });
  const selectedReceipt = receipts.find(r=>r.id===viewGrn) || (linkedGrn?.id===viewGrn?linkedGrn:null);
  const changeGrnFilter=(key:keyof typeof grnFilter,value:string)=>{setGrnFilter(old=>({...old,[key]:value}));setGrnPage(0);};
  const [materialIssues,setMaterialIssues] = useState<any[]>([]);
  const [ledgerItemId,setLedgerItemId] = useState("");
  const [ledgerWarehouseId,setLedgerWarehouseId] = useState("");
  const [trackedLedger,setTrackedLedger] = useState<any>(null);
  const [trackedLedgerError,setTrackedLedgerError] = useState("");
  const [trackedLedgerLoading,setTrackedLedgerLoading] = useState(false);
  async function viewTrackedLedger() {
    setTrackedLedgerError(""); setTrackedLedger(null);
    if (!ledgerItemId || !ledgerWarehouseId) { setTrackedLedgerError("Select an item and warehouse."); return; }
    setTrackedLedgerLoading(true);
    try { setTrackedLedger(await request(`/tracked-ledger?itemId=${encodeURIComponent(ledgerItemId)}&warehouseId=${encodeURIComponent(ledgerWarehouseId)}`)); }
    catch(e:any) { setTrackedLedgerError(e.message || "Could not load tracked ledger."); }
    finally { setTrackedLedgerLoading(false); }
  }
  const [qcRequired,setQcRequired] = useState(true);
  const [grnTrackingText,setGrnTrackingText] = useState("");
  const [acceptedTrackingText,setAcceptedTrackingText] = useState<Record<string,string>>({});
  const [qcValues, setQcValues] = useState<Record<string, { accepted: string; rejected: string }>>({});
  const [summary, setSummary] = useState<any>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [material, setMaterial] = useState({ ...emptyMaterial });
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [supplier, setSupplier] = useState({ ...emptySupplier });
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [warehouse, setWarehouse] = useState({ ...emptyWarehouse });
  const [editingWarehouseId, setEditingWarehouseId] = useState<string | null>(null);

  const [grn, setGrn] = useState({ grnNumber: "", supplierId: "", invoiceNo: "", materialId: "", warehouseId: "", quantity: "", purchaseUnit: "", unitRate: "", accepted: "", rejected: "", pending: "" });
  const [warehouseStock, setWarehouseStock] = useState<{availableBaseQty:number;baseUnit:string}|null>(null);
  const [warehouseStockLoading, setWarehouseStockLoading] = useState(false);
  const [warehouseStockError, setWarehouseStockError] = useState("");
  const [issueTrackingText, setIssueTrackingText] = useState("");
  const [fefoOverrideReason,setFefoOverrideReason]=useState("");
  const [issueTracking, setIssueTracking] = useState<any>(null);
  const [issueTrackingError, setIssueTrackingError] = useState("");
  const [returnIssueLineId, setReturnIssueLineId] = useState("");
  const [returnQuantity, setReturnQuantity] = useState("");
  const [returnSelections, setReturnSelections] = useState<Record<string,string>>({});
  const [returnSearch, setReturnSearch] = useState("");
  const returnLine = materialIssues.filter(i=>i.status==="POSTED").flatMap(i=>i.lines).find((l:any)=>l.id===returnIssueLineId);
  const returnItem = grnItems.find(i=>i.legacyRawMaterialId===returnLine?.materialId);
  const returnOriginal: {trackingKey:string;quantityBase:string;returnedBaseQty:string}[] = returnLine?.trackingAllocations ?? [];
  const returnTracked = returnOriginal.length>0 || (!!returnItem && returnItem.trackingMethod!=="NONE");
  const returnSerial = returnItem?.trackingMethod==="SERIAL";
  const returnRemaining = Math.max(0,Number(returnLine?.quantityBase??0)-Number(returnLine?.returnedBaseQty??0));
  const returnAvailable = (a:typeof returnOriginal[number])=>Math.max(0,Math.round((Number(a.quantityBase)-Number(a.returnedBaseQty))*10000)/10000);
  const returnAllocations = returnOriginal.filter(a=>Number(returnSelections[a.trackingKey])>0).map(a=>({trackingKey:a.trackingKey,quantityBase:Number(returnSelections[a.trackingKey])}));
  const returnTotal = Math.round(returnAllocations.reduce((n,a)=>n+a.quantityBase,0)*10000)/10000;
  const returnQty = returnTracked ? returnTotal : Number(returnQuantity);
  const returnValid = !!returnLine && Number.isFinite(returnQty) && returnQty>0 && returnQty<=returnRemaining+1e-8 && Math.abs(returnQty*10000-Math.round(returnQty*10000))<1e-5 && (!returnTracked || (returnOriginal.length>0 && returnAllocations.every(a=>a.quantityBase<=returnAvailable(returnOriginal.find(o=>o.trackingKey===a.trackingKey)!) && (!returnSerial||a.quantityBase===1) && Math.abs(a.quantityBase*10000-Math.round(a.quantityBase*10000))<1e-5)));
  const [issue, setIssue] = useState({ issueNumber: "", issueTo: "Production", purpose: "", materialId: "", warehouseId: "", quantity: "", approvalRequired: false });
  useEffect(() => {
    setWarehouseStock(null); setWarehouseStockError("");
    if (!issue.materialId || !issue.warehouseId) { setWarehouseStockLoading(false); return; }
    const controller = new AbortController();
    setWarehouseStockLoading(true);
    apiFetch(`/api/inventory/available-stock?materialId=${encodeURIComponent(issue.materialId)}&warehouseId=${encodeURIComponent(issue.warehouseId)}`, { signal: controller.signal })
      .then(async r => { const data = await r.json(); if (!r.ok) throw new Error(data.error || "Could not load warehouse stock"); return data; })
      .then(data => { if (!controller.signal.aborted) setWarehouseStock({ availableBaseQty: Number(data.availableBaseQty), baseUnit: data.baseUnit }); })
      .catch(e => { if (!controller.signal.aborted) setWarehouseStockError(e.message || "Stock unavailable"); })
      .finally(() => { if (!controller.signal.aborted) setWarehouseStockLoading(false); });
    return () => controller.abort();
  }, [issue.materialId, issue.warehouseId, movements]);

  const selectedIssueItem = grnItems.find(i => i.legacyRawMaterialId === issue.materialId);
  useEffect(() => {
    setIssueTracking(null); setIssueTrackingError(""); setIssueTrackingText("");
    if (!issue.materialId || !issue.warehouseId || !selectedIssueItem || selectedIssueItem.trackingMethod === "NONE") return;
    let cancelled = false;
    void request(`/issue-tracking-availability?materialId=${encodeURIComponent(issue.materialId)}&warehouseId=${encodeURIComponent(issue.warehouseId)}`)
      .then(data => { if (!cancelled) setIssueTracking(data); })
      .catch(e => { if (!cancelled) setIssueTrackingError(e.message); });
    return () => { cancelled = true; };
  }, [issue.materialId, issue.warehouseId, grnItems, movements]);
  const [adjust, setAdjust] = useState({ materialId: "", warehouseId: "", direction: "IN", quantity: "", reason: "", referenceNo: "" });
  const selectedMaterial = useMemo(() => materials.find(m => m.id === grn.materialId), [materials, grn.materialId]);
  const selectedGrnItem = grnItems.find(i => i.legacyRawMaterialId === grn.materialId);
  function parseGrnTracking(text:string) {
    if (selectedGrnItem?.trackingMethod !== "BATCH") return parseTrackingText(text);
    return text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(row=>{
      const [key,qty,mfg,expiry,...extra]=row.split(",").map(x=>x.trim());
      if (!key || !qty || extra.length) throw new Error("Use batch,quantity,manufacture,optional expiry.");
      const date=(v?:string)=>{if(!v)return undefined; if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))throw new Error("Use YYYY-MM-DDTHH:mm (IST) for batch dates."); return new Date(v+":00+05:30").toISOString();};
      return {trackingKey:key,quantityBase:Number(qty),manufacturedAt:date(mfg),expiresAt:date(expiry)};
    });
  }
  function parseTrackingText(text: string) {
    return text.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(row => {
      const pos = row.lastIndexOf(",");
      if (pos < 1) throw new Error("Use one tracking key,quantity per line.");
      return { trackingKey: row.slice(0,pos).trim(), quantityBase: Number(row.slice(pos+1).trim()) };
    });
  }

  async function request(path: string, options?: RequestInit) {
    const response = await apiFetch(`/api/inventory${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options?.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }

  async function load() {
    try {
      const [m, s, w, l, sum, q] = await Promise.all([
        request("/materials"), request("/suppliers"), request("/warehouses"),
        request("/stock-ledger"), request("/summary"), request("/pending-inspection")
      ]);
      const itemResponse = await apiFetch("/api/items?all=true");
      if (!itemResponse.ok) throw new Error("Could not load Item Master for Goods Receipts.");
      const itemRows = await itemResponse.json();
      setGrnItems(itemRows);
      setMaterials(m); setSuppliers(s); setWarehouses(w); setMovements(l);
      setSummary(sum); setPendingQC(q); setReceipts(await request("/grn")); setMaterialIssues(await request("/issues")); setError("");
    } catch (e: any) {
      setError(e.message || "Could not load inventory data.");
    }
  }
  useEffect(() => { void load(); }, []);
  useEffect(()=>{if(!initialDocumentId)return;const c=new AbortController();request("/grn/record/"+encodeURIComponent(initialDocumentId),{signal:c.signal}).then(row=>{if(!c.signal.aborted){setLinkedGrn(row);setViewGrn(row.id);}}).catch(e=>{if(!c.signal.aborted)setError(String(e));});return()=>c.abort();},[initialDocumentId]);

  async function submit(e: FormEvent, fn: () => Promise<any>) {
    e.preventDefault(); setBusy(true); setNotice(""); setError("");
    try { await fn(); setNotice("Saved successfully."); await load(); const list = inventoryCreateLists[tab]; if(list) setTab(list); }
    catch (err: any) { setError(err.message || "Could not save."); }
    finally { setBusy(false); }
  }

  async function deactivate(kind: "materials" | "suppliers" | "warehouses", id: string, label: string) {
    if (!window.confirm(`Deactivate this ${label}? Existing stock and transaction history will be preserved.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request(`/${kind}/${id}/deactivate`, { method: "PATCH" });
      setNotice(`${label} deactivated. Existing records have been preserved.`);
      await load();
    } catch (e: any) { setError(e.message || `Could not deactivate ${label}.`); }
    finally { setBusy(false); }
  }

  function startEditMaterial(m: Material) {
    setEditingMaterialId(m.id);
    setMaterial({
      code: m.code, name: m.name, category: m.category?.name || "", baseUnit: m.baseUnit,
      minimumStock: String(m.minimumStock ?? "0"),
      extraUnits: (m.unitConversions || []).filter(c => c.unitName !== m.baseUnit).map(c => `${c.unitName}=${c.factorToBase}`).join(", "),
      supplierId: m.supplierId || m.supplier?.id || ""
    });
    setTab("Create Material");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function startEditSupplier(s: Supplier) {
    setEditingSupplierId(s.id);
    setSupplier({ code: s.code, name: s.name, contact: s.contact || "", phone: s.phone || "", email: s.email || "", address: s.address || "", materialsSupplied: s.materialsSupplied || "" });
    setTab("Create Vendor");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function startEditWarehouse(w: Store) {
    setEditingWarehouseId(w.id); setWarehouse({ code: w.code, name: w.name, location: w.location || "" });
    setTab("Create Warehouse"); window.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(()=>{if(tab!=="Create Vendor"){setEditingSupplierId(null);setSupplier({...emptySupplier});}if(tab!=="Create Warehouse"){setEditingWarehouseId(null);setWarehouse({...emptyWarehouse});}if(tab!=="Create Material"){setEditingMaterialId(null);setMaterial({...emptyMaterial});}},[tab]);
  const sections = inventoryPages.filter(x=>x!=="Overview").map(id=>({id,title:id,description:id.startsWith("Create ")?"Enter a new record":"View records and history",count:null,icon:id.startsWith("Create ")?"＋":"▤"}));

  return <section className="inventory-page">
    <button className="back-link" onClick={onBack}>← Back to dashboard</button>
    <div className="inventory-heading"><div><p className="eyebrow">INVENTORY / WAREHOUSE</p><h1>{tab === "Overview" ? "Inventory & Warehouse" : tab}</h1><p className="muted">Manage inventory items, vendors, warehouses, goods receipts, issues and stock movements.</p></div><button className="secondary-btn" onClick={() => void load()}><RefreshCw size={15} /> Refresh</button></div>
    {notice && <div className="inventory-notice">✓ {notice}<button onClick={() => setNotice("")}>×</button></div>}
    {error && <div className="inventory-error"><AlertTriangle size={15} />{error}<button onClick={() => setError("")}>×</button></div>}

    {tab !== "Overview" && <button className="secondary-btn" onClick={()=>setTab("Overview")}>Back to Inventory Overview</button>}
    {tab === "Overview" && <>
      <div className="inventory-stats">
        <div><span>Active materials</span><b>{summary.materialCount ?? 0}</b></div>
        <button type="button" className="inventory-stat-link" onClick={() => setTab("Vendors")}><span>Vendors</span><b>{summary.supplierCount ?? 0}</b><small>Manage vendors →</small></button>
        <button type="button" className="inventory-stat-link" onClick={() => setTab("Warehouses")}><span>Warehouses</span><b>{summary.warehouseCount ?? 0}</b><small>Manage locations →</small></button>
        <div className="low"><span>At / below minimum stock</span><b>{summary.lowStockCount ?? 0}</b></div>
      </div>
      <div className="inventory-section-grid">{sections.map(item => <button type="button" key={item.id} className="inventory-section-card" onClick={() => setTab(item.id)}><span className="inventory-section-icon">{item.icon}</span><span className="inventory-section-copy"><b>{item.title}</b><small>{item.description}</small></span>{item.count !== null && <strong>{item.count}</strong>}<span className="inventory-section-arrow">→</span></button>)}</div>

      <div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Recent stock movements</h2><p>Latest inward, issue, return and adjustment transactions.</p></div><button className="secondary-btn" onClick={() => setTab("Stock Ledger")}>Full ledger</button></div><MovementTable rows={movements.slice(0, 8)} /></div>
    </>}

    {tab === "Create Material" && <div className="inventory-panel">
      <div className="inventory-panel-head"><div><h2>{editingMaterialId ? "Edit Material" : "Material Master"}</h2><p>Select a base unit and preferred vendor. Add purchase pack units with their conversion into the base unit.</p></div><button className="secondary-btn" onClick={() => { setEditingMaterialId(null); setMaterial({ ...emptyMaterial }); }}>Clear form</button></div>
      <form className="inventory-form" onSubmit={e => submit(e, async () => {
        const payload = {
          code: material.code, name: material.name, category: material.category, baseUnit: material.baseUnit,
          minimumStock: material.minimumStock, supplierId: material.supplierId || null,
          conversions: material.extraUnits.split(",").map(item => item.trim()).filter(Boolean).map(item => {
            const [unitName, factorToBase] = item.split("=").map(v => v.trim());
            return { unitName, factorToBase: Number(factorToBase) };
          })
        };
        await request(editingMaterialId ? `/materials/${editingMaterialId}` : "/materials", { method: editingMaterialId ? "PUT" : "POST", body: JSON.stringify(payload) });
        setMaterial({ ...emptyMaterial }); setEditingMaterialId(null);
      })}>
        <Field label="Material code"><input required value={material.code} onChange={e => setMaterial({ ...material, code: e.target.value })} /></Field>
        <Field label="Material name"><input required value={material.name} onChange={e => setMaterial({ ...material, name: e.target.value })} /></Field>
        <Field label="Category"><input placeholder="Rubber / Chemical / Filler / Oil" value={material.category} onChange={e => setMaterial({ ...material, category: e.target.value })} /></Field>
        <Field label="Preferred Vendor"><select value={material.supplierId} onChange={e => setMaterial({ ...material, supplierId: e.target.value })}><option value="">Select vendor (optional)</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}</select></Field>
        <Field label="Base stock unit"><select value={material.baseUnit} onChange={e => setMaterial({ ...material, baseUnit: e.target.value })}>{["kg", "g", "litre", "ml", "pcs", "bag", "drum", "box", "meter"].map(u => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Minimum stock (base unit)"><input type="number" min="0" step="0.0001" value={material.minimumStock} onChange={e => setMaterial({ ...material, minimumStock: e.target.value })} /></Field>
        <Field label="Additional units and conversion (optional)"><input placeholder="bag=25, drum=200" value={material.extraUnits} onChange={e => setMaterial({ ...material, extraUnits: e.target.value })} /></Field>
        <div className="form-actions"><button className="primary-btn" disabled={busy}>{editingMaterialId ? "Update material" : "Save material"}</button></div>
      </form>
      </div>}
    {tab === "Materials" && <div className="inventory-panel"><button className="primary-btn" onClick={()=>setTab("Create Material")}>+ Create Material</button>
      <h2 className="subheading">Material list</h2><MaterialTable materials={materials} suppliers={suppliers} onEdit={startEditMaterial} onDeactivate={id => void deactivate("materials", id, "material")} />
    </div>}

    {tab === "Create Vendor" && <div className="inventory-panel">
      <div className="inventory-panel-head"><div><h2>{editingSupplierId ? "Edit Vendor" : "Vendor Management"}</h2><p>Maintain vendor contact details and record the materials supplied by each vendor.</p></div><button className="secondary-btn" onClick={() => setTab("Overview")}>Back to inventory</button></div>
      <form className="inventory-form" onSubmit={e => submit(e, async () => {
        await request(editingSupplierId ? `/suppliers/${editingSupplierId}` : "/suppliers", { method: editingSupplierId ? "PUT" : "POST", body: JSON.stringify(supplier) });
        setSupplier({ ...emptySupplier }); setEditingSupplierId(null);
      })}>
        <Field label="Vendor code"><input required value={supplier.code} onChange={e => setSupplier({ ...supplier, code: e.target.value })} /></Field>
        <Field label="Vendor name"><input required value={supplier.name} onChange={e => setSupplier({ ...supplier, name: e.target.value })} /></Field>
        <Field label="Contact person"><input value={supplier.contact} onChange={e => setSupplier({ ...supplier, contact: e.target.value })} /></Field>
        <Field label="Phone"><input value={supplier.phone} onChange={e => setSupplier({ ...supplier, phone: e.target.value })} /></Field>
        <Field label="Email"><input type="email" value={supplier.email} onChange={e => setSupplier({ ...supplier, email: e.target.value })} /></Field>
        <Field label="Address"><input value={supplier.address} onChange={e => setSupplier({ ...supplier, address: e.target.value })} /></Field>
        <Field label="Materials supplied"><textarea rows={2} placeholder="NR, SBR, EPDM, Carbon Black N550, Oil, Chemicals" value={supplier.materialsSupplied} onChange={e => setSupplier({ ...supplier, materialsSupplied: e.target.value })} /></Field>
        <div className="form-actions"><button className="primary-btn" disabled={busy}>{editingSupplierId ? "Update vendor" : "Save vendor"}</button><button type="button" className="secondary-btn" onClick={() => { setSupplier({ ...emptySupplier }); setEditingSupplierId(null); }}>Cancel / Clear</button></div>
      </form>
      </div>}
    {tab === "Vendors" && <div className="inventory-panel"><button className="primary-btn" onClick={()=>setTab("Create Vendor")}>+ Create Vendor</button>
      <h3 className="subheading">Registered vendors ({suppliers.length})</h3>
      <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Code</th><th>Vendor</th><th>Materials supplied</th><th>Contact</th><th>Phone</th><th>Actions</th></tr></thead><tbody>
        {suppliers.map(s => <tr key={s.id}><td>{s.code}</td><td><b>{s.name}</b></td><td>{s.materialsSupplied || "—"}</td><td>{s.contact || "—"}</td><td>{s.phone || "—"}</td><td className="action-cell"><button type="button" className="secondary-btn" onClick={() => startEditSupplier(s)}>Edit</button><button type="button" className="secondary-btn" disabled={busy} onClick={() => void deactivate("suppliers", s.id, "vendor")}>Deactivate</button></td></tr>)}
        {!suppliers.length && <tr><td colSpan={6} className="inventory-empty">No vendors added yet.</td></tr>}
      </tbody></table></div>
    </div>}

    {tab === "Create Warehouse" && <div className="inventory-panel">
      <div className="inventory-panel-head"><div><h2>{editingWarehouseId ? "Edit Warehouse" : "Warehouse Management"}</h2><p>Create and manage multiple storage locations. Stock movements retain their warehouse history.</p></div><button className="secondary-btn" onClick={() => setTab("Overview")}>Back to inventory</button></div>
      <form className="inventory-form" onSubmit={e => submit(e, async () => {
        await request(editingWarehouseId ? `/warehouses/${editingWarehouseId}` : "/warehouses", { method: editingWarehouseId ? "PUT" : "POST", body: JSON.stringify(warehouse) });
        setWarehouse({ ...emptyWarehouse }); setEditingWarehouseId(null);
      })}>
        <Field label="Warehouse code"><input required value={warehouse.code} onChange={e => setWarehouse({ ...warehouse, code: e.target.value })} /></Field>
        <Field label="Warehouse name"><input required value={warehouse.name} onChange={e => setWarehouse({ ...warehouse, name: e.target.value })} /></Field>
        <Field label="Location / description"><input value={warehouse.location} onChange={e => setWarehouse({ ...warehouse, location: e.target.value })} /></Field>
        <div className="form-actions"><button className="primary-btn" disabled={busy}>{editingWarehouseId ? "Update warehouse" : "Add warehouse"}</button><button type="button" className="secondary-btn" onClick={() => { setWarehouse({ ...emptyWarehouse }); setEditingWarehouseId(null); }}>Cancel / Clear</button></div>
      </form>
      </div>}
    {tab === "Warehouses" && <div className="inventory-panel"><button className="primary-btn" onClick={()=>setTab("Create Warehouse")}>+ Create Warehouse</button>
      <h3 className="subheading">Registered warehouses ({warehouses.length})</h3>
      <div className="inventory-warehouse-grid">{warehouses.map(w => <div className="inventory-warehouse-card" key={w.id}><span className="inventory-section-icon">🏭</span><b>{w.name}</b><small>{w.code}</small><small>{w.location || "Location not specified"}</small><span className="stock-ok">Active</span><div className="action-cell"><button type="button" className="secondary-btn" onClick={() => startEditWarehouse(w)}>Edit</button><button type="button" className="secondary-btn" disabled={busy} onClick={() => void deactivate("warehouses", w.id, "warehouse")}>Deactivate</button></div></div>)}</div>
      {!warehouses.length && <div className="inventory-empty">No warehouses added yet.</div>}
    </div>}

    {tab === "Create Goods Receipt" && <div className="inventory-panel"><h2>Goods Receipt Note (GRN)</h2><p className="muted">Select whether QC is required. Every GRN requires independent approval; stock posts only after approval.</p><form className="inventory-form" onSubmit={e => submit(e, async () => {
      await request("/grn", { method: "POST", body: JSON.stringify({ grnNumber: grn.grnNumber, supplierId: grn.supplierId, invoiceNo: grn.invoiceNo, qcRequired, lines: [{ itemId: selectedGrnItem?.id, materialId: grn.materialId, warehouseId: grn.warehouseId, quantity: grn.quantity, purchaseUnit: grn.purchaseUnit, unitRate: grn.unitRate, trackingEntries: selectedGrnItem?.trackingMethod !== "NONE" ? parseGrnTracking(grnTrackingText) : [], acceptedQuantity: grn.accepted || 0, rejectedQuantity: grn.rejected || 0, pendingQuantity: grn.pending || 0 }] }) });
      setGrnTrackingText("");
      setGrn({ ...grn, grnNumber: "", invoiceNo: "", quantity: "", unitRate: "", accepted: "", rejected: "", pending: "" });
    })}>
      <Field label="GRN number"><input required value={grn.grnNumber} onChange={e => setGrn({ ...grn, grnNumber: e.target.value })} /></Field>
      <Field label="Vendor"><select required value={grn.supplierId} onChange={e => setGrn({ ...grn, supplierId: e.target.value })}><option value="">Select vendor</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label="Invoice number"><input value={grn.invoiceNo} onChange={e => setGrn({ ...grn, invoiceNo: e.target.value })} /></Field>
      <Field label="Item Master (purchasable inventory items)"><select required value={grn.materialId} onChange={e => { const i = grnItems.find(x => x.legacyRawMaterialId === e.target.value); setGrnTrackingText(""); setGrn({ ...grn, materialId: e.target.value, purchaseUnit: i?.purchaseUom || i?.inventoryUom || "" }); }}><option value="">Select item</option>{grnItems.filter(i=>i.active && i.purchaseItem && i.inventoryItem && i.legacyRawMaterialId).map(i=><option key={i.id} value={i.legacyRawMaterialId!}>{i.code} · {i.name}</option>)}</select></Field>
      <Field label="Warehouse"><select required value={grn.warehouseId} onChange={e => setGrn({ ...grn, warehouseId: e.target.value })}><option value="">Select warehouse</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
      <Field label="Purchase unit"><select required value={grn.purchaseUnit} onChange={e => setGrn({ ...grn, purchaseUnit: e.target.value })}><option value="">Select unit</option>{selectedGrnItem?.uoms.map(c => <option key={c.unitName}>{c.unitName}</option>)}</select></Field>
      <Field label="QC inspection required?"><select value={qcRequired?"YES":"NO"} onChange={e=>setQcRequired(e.target.value==="YES")}><option value="YES">Yes — send for QC inspection</option><option value="NO">No — skip QC, send directly for approval</option></select></Field>
      <Field label="Received quantity"><input required type="number" min="0.0001" step="any" value={grn.quantity} onChange={e => setGrn({ ...grn, quantity: e.target.value })} /></Field>
      <Field label={`Rate per ${grn.purchaseUnit || "purchase unit"} (₹, excluding tax)`}><input required type="number" min="0" step="0.0001" value={grn.unitRate} onChange={e => setGrn({ ...grn, unitRate: e.target.value })} /></Field>
      <p className="muted">Material value: ₹{(Number(grn.quantity || 0) * Number(grn.unitRate || 0)).toFixed(2)} (excluding tax). Equivalent base-unit rate: ₹{(() => { const f = Number(selectedGrnItem?.uoms.find(u => u.unitName === grn.purchaseUnit)?.factorToBase || 1); return f > 0 ? (Number(grn.unitRate || 0) / f).toFixed(4) : "—"; })()} per {selectedGrnItem?.inventoryUom || "base unit"}.</p>
      {selectedGrnItem && selectedGrnItem.trackingMethod !== "NONE" && <Field label={`${selectedGrnItem?.trackingMethod} tracking — one allocation per line`}><textarea required rows={4} placeholder={selectedGrnItem.trackingMethod === "SERIAL" ? "SN-001,1\nSN-002,1" : "BATCH-001,40,2026-12-06T09:00"} value={grnTrackingText} onChange={e=>setGrnTrackingText(e.target.value)}/>{(selectedGrnItem.trackingMethod==="BATCH"||selectedGrnItem.kind==="FINISHED_GOOD")&&<p className="muted">Batch format: key,base quantity,manufacturing date/time (YYYY-MM-DDTHH:mm IST),optional supplier expiry (same format). {selectedGrnItem.kind!=="FINISHED_GOOD"&&selectedGrnItem.shelfLifePolicy?.enabled?`Manufacture required; configured shelf life: ${selectedGrnItem.shelfLifePolicy.duration} ${selectedGrnItem.shelfLifePolicy.unit}. Expiry calculated on save; earlier supplier expiry takes priority.`:"Dates optional when shelf life is disabled."}</p>}<small>Use inventory base units ({selectedGrnItem.inventoryUom}). Total must match received quantity converted to base units. For QC receipts, assign accepted keys after inspection.</small></Field>}
      <p className="muted">{qcRequired?"Entire received quantity will remain pending QC until inspected.":"Entire received quantity will be treated as accepted, but will NOT enter available stock until approved."}</p>
      <div className="form-actions"><button className="primary-btn" disabled={busy || !warehouses.length || !suppliers.length || !grnItems.some(i=>i.active&&i.purchaseItem&&i.inventoryItem&&i.legacyRawMaterialId)}>Save GRN for review</button></div>
    </form></div>}

    {tab === "Pending QC" && <div className="inventory-panel"><h2>Pending incoming inspection</h2><p className="muted">QC updates accepted and rejected quantities. Stock remains unavailable until independent approval. Enter quantities in the material base unit.</p>
      {pendingQC.map((line: any) => <form key={line.id} className="qc-row" onSubmit={e => submit(e, async () => { const v = qcValues[line.id] || { accepted: "", rejected: "" }; await request(`/quality-inspection/${line.id}`, { method: "POST", body: JSON.stringify({ acceptedBaseQty: v.accepted || 0, rejectedBaseQty: v.rejected || 0 }) }); setQcValues({ ...qcValues, [line.id]: { accepted: "", rejected: "" } }); })}>
        <div className="qc-info"><b>{line.material.name}</b><small>{line.receipt.grnNumber} · {line.receipt.supplier.name} · {line.warehouse.name}</small><span>Pending: {line.pendingBaseQty} {line.material.baseUnit}</span></div>
        <Field label="Accepted (base unit)"><input type="number" min="0" step="any" value={qcValues[line.id]?.accepted || ""} onChange={e => setQcValues({ ...qcValues, [line.id]: { ...(qcValues[line.id] || { accepted: "", rejected: "" }), accepted: e.target.value } })} /></Field>
        <Field label="Rejected (base unit)"><input type="number" min="0" step="any" value={qcValues[line.id]?.rejected || ""} onChange={e => setQcValues({ ...qcValues, [line.id]: { ...(qcValues[line.id] || { accepted: "", rejected: "" }), rejected: e.target.value } })} /></Field>
        <button className="primary-btn" disabled={busy}>Save inspection</button>
      </form>)}
      {!pendingQC.length && <div className="inventory-empty">No pending incoming inspections.</div>}
    </div>}

    {tab === "GRN Approvals" && <div className="inventory-panel"><h2>GRN revision approvals</h2>{receipts.flatMap(r=>(r.revisions||[]).filter((v:any)=>v.status==="PENDING").map((v:any)=><div key={v.id}><b>{r.grnNumber} — Revision {v.number}</b><p>Invoice: {v.oldInvoice||"—"} → {v.newInvoice||"—"}</p><p>Notes: {v.oldNotes||"—"} → {v.newNotes||"—"}</p><p>Reason: {v.reason} · Maker: {v.createdById}</p><button className="primary-btn" disabled={busy} onClick={()=>{if(window.confirm("Approve metadata revision?"))void submit({preventDefault(){}} as FormEvent,()=>request(`/grn-revisions/${v.id}/approve`,{method:"POST",body:"{}"}));}}>Approve revision</button> <button className="secondary-btn" disabled={busy} onClick={()=>{const reason=window.prompt("Rejection reason");if(reason?.trim())void submit({preventDefault(){}} as FormEvent,()=>request(`/grn-revisions/${v.id}/reject`,{method:"POST",body:JSON.stringify({reason})}));}}>Reject revision</button></div>))}</div>}
    {tab === "GRN Approvals" && <div className="inventory-panel"><h2>Goods Receipt approval queue</h2><p className="muted">An authorized manager or administrator must approve each GRN. The GRN creator cannot approve their own document. Only approval posts accepted stock.</p>
      <div style={{overflowX:"auto"}}><table><thead><tr><th>GRN</th><th>Vendor</th><th>Item(s)</th><th>QC</th><th>Status</th><th>Accepted (base)</th><th>Receipt value (₹)</th><th>Actions</th></tr></thead><tbody>{receipts.filter(r=>r.status==="PENDING_APPROVAL").map(r=><tr key={r.id}><td>{r.grnNumber}</td><td>{r.supplier?.name}</td><td>{r.lines.map((l: any) => <div key={l.id} style={{ marginBottom: 4 }}><strong>{l.material?.name || "Unknown item"}</strong>{l.material?.code ? ` (${l.material.code})` : ""}<span style={{ display: "block", fontSize: 12, color: "#64748b" }}>Accepted: {Number(l.acceptedBaseQty)} {l.material?.baseUnit || ""}</span>{l.trackingEntries?.length>0 && <div style={{marginTop:6}}><small>Received tracking: {l.trackingEntries.map((e:any)=>`${e.trackingKey} (${e.receivedBaseQty})`).join(", ")}</small>{r.status === "PENDING_APPROVAL" ? <><textarea rows={3} style={{width:"100%"}} value={acceptedTrackingText[l.id] ?? l.trackingEntries.filter((e:any)=>Number(e.acceptedBaseQty)>0).map((e:any)=>`${e.trackingKey},${e.acceptedBaseQty}`).join("\n")} onChange={e=>setAcceptedTrackingText({...acceptedTrackingText,[l.id]:e.target.value})} placeholder="Accepted key,base quantity"/><button type="button" className="secondary-btn" disabled={busy||r.status!=="PENDING_APPROVAL"} onClick={()=>void submit({preventDefault(){}} as FormEvent,()=>request(`/grn/lines/${l.id}/accepted-tracking`,{method:"POST",body:JSON.stringify({entries:parseTrackingText(acceptedTrackingText[l.id] ?? l.trackingEntries.filter((e:any)=>Number(e.acceptedBaseQty)>0).map((e:any)=>`${e.trackingKey},${e.acceptedBaseQty}`).join("\n"))})}))}>Save accepted tracking</button></> : <div style={{fontSize:12,color:"#475569",marginTop:4}}>Accepted tracking (locked): {l.trackingEntries.filter((e:any)=>Number(e.acceptedBaseQty)>0).map((e:any)=>`${e.trackingKey} (${e.acceptedBaseQty})`).join(", ") || "None"}</div>}</div>}</div>)}</td><td>{r.qcRequired?"Required":"Skipped"}</td><td>{r.status}</td><td>{r.lines.reduce((sum:number,l:any)=>sum+Number(l.acceptedBaseQty),0)}</td><td>{r.lines.reduce((sum:number,l:any)=>sum+Number(l.lineValue||0),0).toFixed(2)}</td><td>{r.status==="PENDING_APPROVAL"&&<><button type="button" className="primary-btn" disabled={busy} onClick={()=>{if(window.confirm(`Approve ${r.grnNumber} and post accepted stock?`))void submit({preventDefault(){}} as FormEvent,()=>request(`/grn/${r.id}/approve`,{method:"POST",body:"{}"}));}}>Approve + Post</button><button type="button" className="secondary-btn" disabled={busy} onClick={()=>{const reason=window.prompt(`Reason for rejecting ${r.grnNumber}:`);if(reason?.trim())void submit({preventDefault(){}} as FormEvent,()=>request(`/grn/${r.id}/reject`,{method:"POST",body:JSON.stringify({reason})}));}}>Reject</button></>}</td></tr>)}</tbody></table></div>{!receipts.some(r=>r.status==="PENDING_APPROVAL")&&<p>No pending receipts.</p>}</div>}

    {tab === "Create Material Issue" && <div className="inventory-panel"><h2>Issue material to production</h2><p className="muted">Enter issue quantity in the material's base unit. The system checks available stock before posting.</p><form className="inventory-form" onSubmit={e => submit(e, async () => {
      await request("/issues", { method: "POST", body: JSON.stringify({ issueNumber: issue.issueNumber, issueTo: issue.issueTo, purpose: issue.purpose, lines: [{ materialId: issue.materialId, warehouseId: issue.warehouseId, quantityBase: issue.quantity, trackingAllocations: selectedIssueItem && selectedIssueItem.trackingMethod !== "NONE" ? parseTrackingText(issueTrackingText) : [] }], approvalRequired: issue.approvalRequired, fefoOverrideReason }) });
      setIssue({ ...issue, issueNumber: "", quantity: "", purpose: "" }); setIssueTrackingText(""); setFefoOverrideReason("");
    })}>
      <Field label="Issue voucher number"><input required value={issue.issueNumber} onChange={e => setIssue({ ...issue, issueNumber: e.target.value })} /></Field>
      <Field label="Issued to"><input required value={issue.issueTo} onChange={e => setIssue({ ...issue, issueTo: e.target.value })} /></Field>
      <Field label="Purpose / batch"><input value={issue.purpose} onChange={e => setIssue({ ...issue, purpose: e.target.value })} /></Field>
      <Field label="Material"><select required value={issue.materialId} onChange={e => setIssue({ ...issue, materialId: e.target.value })}><option value="">Select material</option>{materials.map(m => <option key={m.id} value={m.id}>{m.name} · {m.stock} {m.baseUnit} available</option>)}</select></Field>
      <Field label="Warehouse"><select required value={issue.warehouseId} onChange={e => setIssue({ ...issue, warehouseId: e.target.value })}><option value="">Select warehouse</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
      <p className="muted">{!issue.materialId || !issue.warehouseId ? "Select a material and warehouse to see available stock." : warehouseStockLoading ? "Checking selected warehouse stock…" : warehouseStockError ? `Stock lookup failed: ${warehouseStockError}` : warehouseStock ? `Available in selected warehouse: ${warehouseStock.availableBaseQty} ${warehouseStock.baseUnit}` : "Checking warehouse stock…"}</p>
      <Field label="Quantity (base unit)"><input required type="number" min="0.0001" step="any" value={issue.quantity} onChange={e => setIssue({ ...issue, quantity: e.target.value })} /></Field>
      {selectedIssueItem && selectedIssueItem.trackingMethod !== "NONE" && <div style={{gridColumn:"1 / -1"}}>
        <h3>{selectedIssueItem.trackingMethod} allocation</h3><p className="muted">Leave blank for configured FEFO/FIFO automatic allocation. Manual policy requires explicit allocations.</p>
        {issueTrackingError && <p style={{color:"#b91c1c"}}>{issueTrackingError}</p>}
        {issueTracking && <p className="muted">Available: {issueTracking.balances?.map((b:any)=>`${b.trackingKey}: ${b.quantityBase}`).join(" · ") || "None"}</p>}
        <Field label="Batch/serial,quantity — one per line"><textarea rows={4} value={issueTrackingText} onChange={e=>setIssueTrackingText(e.target.value)} placeholder={selectedIssueItem.trackingMethod === "SERIAL" ? "SN-001,1\nSN-002,1" : "BATCH-001,5\nBATCH-002,10"}/></Field>
        <Field label="FEFO deviation reason (administrator only)"><textarea maxLength={1000} value={fefoOverrideReason} onChange={e=>setFefoOverrideReason(e.target.value)}/></Field><small>Pending deviations require an independent administrator to approve. Expired stock cannot be overridden.</small><small>Allocations must total the issue quantity. Serial quantities must be 1 each.</small>
      </div>}
      <Field label="Approval required"><select value={issue.approvalRequired ? "yes" : "no"} onChange={e => setIssue({ ...issue, approvalRequired: e.target.value === "yes" })}><option value="no">No — post stock immediately</option><option value="yes">Yes — request independent approval</option></select></Field>
      <div className="form-actions"><button className="primary-btn" disabled={busy || warehouseStockLoading || !warehouseStock || Number(issue.quantity) > warehouseStock.availableBaseQty || (!!selectedIssueItem && selectedIssueItem.trackingMethod !== "NONE" && (!issueTracking || !!issueTrackingError))}>{issue.approvalRequired ? "Submit for approval" : "Post material issue"}</button></div>
    </form></div>}

    {tab === "Issue Approvals" && <div className="inventory-panel"><h2>Material Issue approval queue</h2><p className="muted">Only authorized approvers may post pending issues. The creator cannot approve their own issue. Stock is checked again when posting.</p><div style={{overflowX:"auto"}}><table><thead><tr><th>Issue</th><th>Issued to</th><th>Material(s)</th><th>Status</th><th>Actions</th></tr></thead><tbody>{materialIssues.filter(i=>i.status==="PENDING_APPROVAL").map(i=><tr key={i.id}><td>{i.issueNumber}</td><td>{i.issueTo}</td><td>{i.lines.map((l:any)=><div key={l.id}>{l.material?.name} ({l.material?.code}) — {Number(l.quantityBase)} {l.material?.baseUnit} · {l.warehouse?.name}</div>)}</td><td>{i.status}{(i as any).fefoOverrideReason&&<p>FEFO reason: {(i as any).fefoOverrideReason}</p>}</td><td><button type="button" className="primary-btn" disabled={busy} onClick={()=>{if(window.confirm(`Approve and post ${i.issueNumber}?`))void submit({preventDefault(){}} as FormEvent,()=>request(`/issues/${i.id}/approve`,{method:"POST",body:"{}"}));}}>Approve + Post</button><button type="button" className="secondary-btn" disabled={busy} onClick={()=>{const reason=window.prompt(`Reason for rejecting ${i.issueNumber}:`);if(reason?.trim())void submit({preventDefault(){}} as FormEvent,()=>request(`/issues/${i.id}/reject`,{method:"POST",body:JSON.stringify({reason})}));}}>Reject</button></td></tr>)}</tbody></table></div>{!materialIssues.some(i=>i.status==="PENDING_APPROVAL")&&<p>No pending material issues.</p>}
    </div>}
    {(tab === "Material Issues" || tab === "View Material Issue") && <MaterialIssueRegister issues={materialIssues} warehouses={warehouses} tab={tab} setTab={setTab} />}
    {tab === "Create Material Return" && <div className="inventory-panel"><h3>Return issued material</h3>
    <p className="muted">Returns must reference a posted issue line and its originally issued batch/serial. Historical issues without tracking cannot be returned here.</p>
    <form className="inventory-form" onSubmit={e=>{e.preventDefault();if(!returnValid||busy)return;void submit(e,async()=>{await request("/returns",{method:"POST",body:JSON.stringify({issueLineId:returnIssueLineId,quantityBase:returnQty,notes:returnNotes,trackingAllocations:returnTracked?returnAllocations:[]})});setReturnQuantity("");setReturnSelections({});setReturnSearch("");setReturnNotes("");setReturnIssueLineId("");});}}>
      <Field label="Posted issue line"><select required value={returnIssueLineId} onChange={e=>{setReturnIssueLineId(e.target.value);setReturnSelections({});setReturnSearch("");setReturnQuantity("");}}><option value="">Select issue line</option>{materialIssues.filter(i=>i.status==="POSTED").flatMap(i=>i.lines.filter((l:any)=>Number(l.quantityBase)>Number(l.returnedBaseQty)).map((l:any)=><option key={l.id} value={l.id}>{i.issueNumber} · {l.material?.name} · {l.warehouse?.name} · remaining {Number(l.quantityBase)-Number(l.returnedBaseQty)}</option>))}</select></Field>
      <Field label="Return reason / notes"><input value={returnNotes} onChange={e=>setReturnNotes(e.target.value)}/></Field>
      <Field label={`Return quantity (${returnLine?.material?.baseUnit??"base UoM"})`}><input required type="number" min="0.0001" step="0.0001" max={returnRemaining} readOnly={returnTracked} value={returnTracked?returnTotal:returnQuantity} onChange={e=>setReturnQuantity(e.target.value)}/></Field>
      {returnLine && returnTracked && <div style={{gridColumn:"1 / -1"}}>
        <h3>Select originally issued {returnSerial?"serial numbers":"batches / serial numbers"}</h3>
        {!returnOriginal.length ? <div className="inventory-error">Historical issue has no tracking allocation. Controlled reconciliation is required before return.</div> : <>
          <p className="muted">Choose from the original issue only. Return quantity is calculated automatically. Fully returned allocations cannot be selected.</p>
          <Field label="Search batch / serial"><input value={returnSearch} onChange={e=>setReturnSearch(e.target.value)} placeholder="Search number"/></Field>
          <div style={{overflowX:"auto",maxHeight:320,marginTop:12}}><table><thead><tr><th>Batch / serial</th><th>Issued</th><th>Already returned</th><th>Returnable</th><th>Return now</th></tr></thead><tbody>{returnOriginal.filter(a=>a.trackingKey.toLowerCase().includes(returnSearch.toLowerCase())).map(a=><tr key={a.trackingKey}><td>{a.trackingKey}</td><td>{Number(a.quantityBase)}</td><td>{Number(a.returnedBaseQty)}</td><td>{returnAvailable(a)}</td><td>{returnSerial?<input aria-label={`Return serial ${a.trackingKey}`} type="checkbox" disabled={returnAvailable(a)<1||busy} checked={returnSelections[a.trackingKey]==="1"} onChange={e=>setReturnSelections(v=>({...v,[a.trackingKey]:e.target.checked?"1":""}))}/>:<input aria-label={`Return quantity for ${a.trackingKey}`} type="number" min="0" max={returnAvailable(a)} step="0.0001" disabled={returnAvailable(a)<=0||busy} value={returnSelections[a.trackingKey]??""} onChange={e=>setReturnSelections(v=>({...v,[a.trackingKey]:e.target.value}))}/>}</td></tr>)}</tbody></table></div>
          <p>Selected quantity: <strong>{returnTotal} {returnLine.material?.baseUnit}</strong> · Remaining issue quantity: {returnRemaining}</p>
          <button type="button" className="secondary-btn" onClick={()=>setReturnSelections({})}>Clear selection</button>
        </>}
      </div>}
      <div className="form-actions"><button className="primary-btn" disabled={busy||!returnValid}>Post return</button></div>
    </form></div>}

    {tab === "Create Stock Adjustment" && <div className="inventory-panel"><h2>Stock adjustment</h2><p className="muted">Use only for approved physical stock corrections. Enter the reason for audit traceability.</p><form className="inventory-form" onSubmit={e => submit(e, async () => {
      await request("/adjustments", { method: "POST", body: JSON.stringify({ materialId: adjust.materialId, warehouseId: adjust.warehouseId, direction: adjust.direction, quantityBase: adjust.quantity, reason: adjust.reason, referenceNo: adjust.referenceNo }) });
      setAdjust({ ...adjust, quantity: "", reason: "", referenceNo: "" });
    })}>
      <Field label="Material"><select required value={adjust.materialId} onChange={e => setAdjust({ ...adjust, materialId: e.target.value })}><option value="">Select material</option>{materials.map(m => <option key={m.id} value={m.id}>{m.name} · {m.stock} {m.baseUnit}</option>)}</select></Field>
      <Field label="Warehouse"><select required value={adjust.warehouseId} onChange={e => setAdjust({ ...adjust, warehouseId: e.target.value })}><option value="">Select warehouse</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
      <Field label="Adjustment direction"><select value={adjust.direction} onChange={e => setAdjust({ ...adjust, direction: e.target.value })}><option value="IN">Increase stock</option><option value="OUT">Decrease stock</option></select></Field>
      <Field label="Quantity (base unit)"><input required type="number" min="0.0001" step="any" value={adjust.quantity} onChange={e => setAdjust({ ...adjust, quantity: e.target.value })} /></Field>
      <Field label="Reason"><input required value={adjust.reason} onChange={e => setAdjust({ ...adjust, reason: e.target.value })} placeholder="Physical count difference / damage" /></Field>
      <Field label="Reference number"><input value={adjust.referenceNo} onChange={e => setAdjust({ ...adjust, referenceNo: e.target.value })} /></Field>
      <div className="form-actions"><button className="primary-btn" disabled={busy}>Post adjustment</button></div>
    </form></div>}

    {(tab === "View Goods Receipt" || tab === "Edit Goods Receipt") && (!selectedReceipt || (tab === "Edit Goods Receipt" && !revisionEdit)) && <button className="secondary-btn" onClick={()=>setTab("Goods Receipts")}>Back to Goods Receipts</button>}
    {tab === "Inventory Stock" && <UnifiedInventoryReport />}
    {tab === "Goods Receipts" && <div className="inventory-panel">
      <button className="primary-btn" onClick={()=>{setViewGrn(null);setTab("Create Goods Receipt");}}>+ Create Goods Receipt</button>
      <h2>Goods receipt register</h2>
      <div style={{display:"flex",flexWrap:"wrap",gap:12,marginBottom:16}}>
        <Field label="Search GRN / invoice / item"><input value={grnFilter.search} onChange={e=>changeGrnFilter("search",e.target.value)}/></Field>
        <Field label="Vendor"><select value={grnFilter.vendor} onChange={e=>changeGrnFilter("vendor",e.target.value)}><option value="">All vendors</option>{suppliers.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></Field>
        <Field label="Warehouse"><select value={grnFilter.warehouse} onChange={e=>changeGrnFilter("warehouse",e.target.value)}><option value="">All warehouses</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
        <Field label="Status"><select value={grnFilter.status} onChange={e=>changeGrnFilter("status",e.target.value)}><option value="">All statuses</option>{["PENDING_QC","PENDING_APPROVAL","APPROVED","REJECTED"].map(v=><option key={v}>{v}</option>)}</select></Field>
        <Field label="Received from (UTC)"><input type="date" value={grnFilter.from} onChange={e=>changeGrnFilter("from",e.target.value)}/></Field>
        <Field label="Received to (UTC)"><input type="date" value={grnFilter.to} onChange={e=>changeGrnFilter("to",e.target.value)}/></Field>
        <button className="secondary-btn" onClick={()=>{setGrnFilter({search:"",vendor:"",warehouse:"",status:"",from:"",to:""});setGrnPage(0);}}>Clear filters</button>
      </div>
      <p>{filteredGrns.length} receipts found</p>
      <button className="secondary-btn" onClick={()=>{const escapeCsv=(v:any)=>{let x=String(v??"");if(/^[=+@\-\t\r\n]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';};const rows=[["GRN","Received date","Vendor","Invoice","Item code","Item","Received qty","Purchase UoM","Accepted qty","Rejected qty","Base UoM","Warehouse","Status"],...filteredGrns.flatMap(r=>r.lines.map((l:any)=>[r.grnNumber,r.receivedAt,r.supplier?.name,r.invoiceNo,l.material?.code,l.material?.name,l.receivedQuantity,l.purchaseUnit,l.acceptedBaseQty,l.rejectedBaseQty,l.material?.baseUnit,l.warehouse?.name,r.status]))];const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(escapeCsv).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="goods-receipts.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Export filtered CSV</button>
      <div className="inventory-table-wrap grn-register"><table className="inventory-table"><thead><tr>{["GRN","Received date","Vendor","Invoice","Item code","Item","Received qty","Purchase UoM","Accepted qty","Rejected qty","Base UoM","Warehouse","Status","Actions"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{filteredGrns.slice(grnPage*25,grnPage*25+25).flatMap(r=>r.lines.map((l:any)=><tr key={l.id}><td>{r.grnNumber}</td><td>{new Date(r.receivedAt).toLocaleString()}</td><td>{r.supplier?.name}</td><td>{r.invoiceNo||"—"}</td><td>{l.material?.code}</td><td>{l.material?.name}</td><td>{l.receivedQuantity}</td><td>{l.purchaseUnit}</td><td>{l.acceptedBaseQty}</td><td>{l.rejectedBaseQty}</td><td>{l.material?.baseUnit}</td><td>{l.warehouse?.name}</td><td>{r.status}{r.revisions?.some((v:any)=>v.status==="PENDING")&&<div>Revision pending</div>}</td><td><button className="secondary-btn" onClick={()=>{setRevisionEdit(null);setViewGrn(r.id);setTab("View Goods Receipt");window.scrollTo(0,0);}}>View</button> <button className="secondary-btn" disabled={busy||r.status!=="APPROVED"||!r.postedAt||r.revisions?.some((v:any)=>v.status==="PENDING")} onClick={()=>{setViewGrn(r.id);setRevisionEdit({id:r.id,invoiceNo:r.invoiceNo||"",notes:r.notes||"",reason:"",effectiveAt:new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)});setTab("Edit Goods Receipt");window.scrollTo(0,0);}}>Edit</button></td></tr>))}</tbody></table></div>
      <button className="secondary-btn" disabled={grnPage===0} onClick={()=>setGrnPage(p=>p-1)}>Previous</button> <button className="secondary-btn" disabled={(grnPage+1)*25>=filteredGrns.length} onClick={()=>setGrnPage(p=>p+1)}>Next</button>
    </div>}
    {tab === "Edit Goods Receipt" && revisionEdit && selectedReceipt && <div className="inventory-panel"><h2>GRN {selectedReceipt.grnNumber} · {selectedReceipt.supplier?.name}</h2><p>{selectedReceipt.status} — existing stock remains unchanged</p><div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Item</th><th>Received</th><th>Accepted (base)</th><th>Rejected (base)</th><th>Warehouse</th></tr></thead><tbody>{selectedReceipt.lines.map((l:any)=><tr key={l.id}><td>{l.material?.code} — {l.material?.name}</td><td>{l.receivedQuantity} {l.purchaseUnit}</td><td>{l.acceptedBaseQty} {l.material?.baseUnit}</td><td>{l.rejectedBaseQty} {l.material?.baseUnit}</td><td>{l.warehouse?.name}</td></tr>)}</tbody></table></div><form className="inventory-form" onSubmit={e=>submit(e,async()=>{await request(`/grn/${revisionEdit.id}/revisions`,{method:"POST",body:JSON.stringify({invoiceNo:revisionEdit.invoiceNo,notes:revisionEdit.notes,reason:revisionEdit.reason,effectiveAt:new Date(revisionEdit.effectiveAt).toISOString()})});setRevisionEdit(null);setTab("View Goods Receipt");window.scrollTo(0,0);})}>
        <h2>Edit approved GRN — invoice and notes only</h2><p>Stock, QC and batch allocations remain locked.</p>
        <Field label="Invoice"><input value={revisionEdit.invoiceNo} onChange={e=>setRevisionEdit({...revisionEdit,invoiceNo:e.target.value})}/></Field>
        <Field label="Notes"><textarea value={revisionEdit.notes} onChange={e=>setRevisionEdit({...revisionEdit,notes:e.target.value})}/></Field>
        <Field label="Modification reason"><input required minLength={3} value={revisionEdit.reason} onChange={e=>setRevisionEdit({...revisionEdit,reason:e.target.value})}/></Field>
        <Field label="Effective date/time"><input required type="datetime-local" value={revisionEdit.effectiveAt} onChange={e=>setRevisionEdit({...revisionEdit,effectiveAt:e.target.value})}/></Field>
        <button className="primary-btn" disabled={busy}>Submit for re-approval</button><button type="button" className="secondary-btn" onClick={()=>{setRevisionEdit(null);setViewGrn(null);setTab("Goods Receipts");}}>Cancel</button>
      </form></div>}
      {tab === "View Goods Receipt" && selectedReceipt&&<div className="inventory-panel"><div className="inventory-panel-head"><h2>GRN {selectedReceipt.grnNumber}</h2><DiscussDocumentButton kind="GRN" id={selectedReceipt.id}/></div><p>{selectedReceipt.status} · {selectedReceipt.supplier?.name}</p><p>Recorded: {new Date(selectedReceipt.createdAt).toLocaleString()}</p><p>Invoice: {selectedReceipt.invoiceNo||"—"}</p><p>Notes: {selectedReceipt.notes||"—"}</p>{selectedReceipt.lines.map((l:any)=><div key={l.id}><strong>{l.material?.code} — {l.material?.name}</strong><p>Received {l.receivedQuantity} {l.purchaseUnit}; accepted {l.acceptedBaseQty} {l.material?.baseUnit}; warehouse {l.warehouse?.name}</p>{l.trackingEntries?.map((t:any)=><p key={t.id}>{t.trackingKey}: received {t.receivedBaseQty}, accepted {t.acceptedBaseQty} · Manufactured: {t.manufacturedAt?new Date(t.manufacturedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"Not recorded"} · Expiry: {t.expiresAt?new Date(t.expiresAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"Not recorded"}</p>)}</div>)}<h3>Revision history</h3>{(selectedReceipt.revisions||[]).map((v:any)=><div key={v.id}><b>Revision {v.number} — {v.status}</b><p>Invoice: {v.oldInvoice||"—"} → {v.newInvoice||"—"}</p><p>Notes: {v.oldNotes||"—"} → {v.newNotes||"—"}</p><p>Reason: {v.reason} · Maker: {v.createdById} · Recorded: {new Date(v.createdAt).toLocaleString()} · Effective: {new Date(v.effectiveAt).toLocaleString()}</p>{v.decidedAt&&<p>Decision: {v.decidedById} · {new Date(v.decidedAt).toLocaleString()} · {v.rejectionReason||""}</p>}</div>)}<button className="secondary-btn" onClick={()=>{setViewGrn(null);setRevisionEdit(null);setTab("Goods Receipts");}}>Back to List</button></div>}
    {(["Material Returns","Stock Adjustments","View Material Return","View Stock Adjustment"].includes(tab)) && <MovementRegister key={tab.includes("Return")?"return":"adjustment"} kind={tab.includes("Return")?"return":"adjustment"} tab={tab} setTab={setTab} warehouses={warehouses} />}
    {tab === "Stock Ledger" && <div className="inventory-panel"><div className="inventory-panel-head"><div><h2>Stock Ledger</h2><p>Only posted inventory movements appear here. Rejected issues are shown in Issue Approvals → Material Issue history.</p></div></div><UnifiedInventoryReport initialHistory />
      <div style={{marginTop:28}}><h3>Batch / Serial Tracked Inventory Ledger</h3><p className="muted">Select an item and warehouse to inspect tracked movements, balances, and reconciliation. Historical untracked issues may cause a difference.</p>
      <div className="inventory-form"><Field label="Tracked item"><select value={ledgerItemId} onChange={e=>{setLedgerItemId(e.target.value);setTrackedLedger(null);}}><option value="">Select item</option>{grnItems.filter(i=>i.trackingMethod!=="NONE").map(i=><option key={i.id} value={i.id}>{i.code} — {i.name} ({i.trackingMethod})</option>)}</select></Field>
      <Field label="Warehouse"><select value={ledgerWarehouseId} onChange={e=>{setLedgerWarehouseId(e.target.value);setTrackedLedger(null);}}><option value="">Select warehouse</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}</select></Field>
      <div className="form-actions"><button type="button" className="secondary-btn" disabled={trackedLedgerLoading} onClick={()=>void viewTrackedLedger()}>{trackedLedgerLoading?"Loading…":"View tracked ledger"}</button></div></div>
      {trackedLedgerError&&<p className="inventory-error">{trackedLedgerError}</p>}
      {trackedLedger&&<div><p><b>Tracked:</b> {trackedLedger.trackedBaseQty} &nbsp; <b>Warehouse:</b> {trackedLedger.warehouseBaseQty??"Unavailable"} &nbsp; <b>Difference:</b> {trackedLedger.differenceBaseQty??"Unavailable"} &nbsp; <b>Reconciled:</b> {trackedLedger.reconciled?"Yes":"No — review required"}</p>
      {!trackedLedger.reconciled&&<p className="inventory-error">Tracked balance does not match warehouse stock. Do not use tracked balances for issuing until reconciled.</p>}
      <h4>Current batch / serial balances</h4><div style={{overflowX:"auto"}}><table><thead><tr><th>Batch / Serial</th><th>Balance (base units)</th></tr></thead><tbody>{trackedLedger.balances?.map((b:any)=><tr key={b.trackingKey}><td>{b.trackingKey}</td><td>{b.quantityBase}</td></tr>)}{!trackedLedger.balances?.length&&<tr><td colSpan={2}>No tracking balances found.</td></tr>}</tbody></table></div>
      <h4>Tracked movements</h4><div style={{overflowX:"auto"}}><table><thead><tr><th>Date</th><th>Movement</th><th>Batch / Serial</th><th>Change</th><th>Balance</th><th>Source</th></tr></thead><tbody>{trackedLedger.movements?.map((m:any)=><tr key={m.id}><td>{new Date(m.createdAt).toLocaleString()}</td><td>{m.movementType}</td><td>{m.trackingKey}</td><td>{m.quantityBase}</td><td>{m.balanceAfterBaseQty}</td><td>{m.sourceType} / {m.sourceId}</td></tr>)}{!trackedLedger.movements?.length&&<tr><td colSpan={6}>No tracked movements found.</td></tr>}</tbody></table></div></div>}
      </div></div>}
  </section>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="inventory-field"><span>{label}</span>{children}</label>;
}

function MaterialTable({ materials, suppliers, onEdit, onDeactivate }: { materials: Material[]; suppliers: Supplier[]; onEdit: (m: Material) => void; onDeactivate: (id: string) => void }) {
  return <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Code</th><th>Material</th><th>Vendor</th><th>Category</th><th>Stock</th><th>Base unit</th><th>Minimum</th><th>Status</th><th>Actions</th></tr></thead><tbody>
    {materials.map(m => <tr key={m.id}><td>{m.code}</td><td><b>{m.name}</b></td><td>{m.supplier?.name || suppliers.find(s => s.id === m.supplierId)?.name || "—"}</td><td>{m.category?.name || "—"}</td><td><b>{Number(m.stock).toLocaleString(undefined,{maximumFractionDigits:6})}</b></td><td>{m.baseUnit}</td><td>{m.minimumStock}</td><td><span className={Number(m.stock) <= Number(m.minimumStock) ? "stock-low" : "stock-ok"}>{Number(m.stock) <= Number(m.minimumStock) ? "Low stock" : "In stock"}</span></td><td className="action-cell"><button type="button" className="secondary-btn" onClick={() => onEdit(m)}>Edit</button><button type="button" className="secondary-btn" onClick={() => onDeactivate(m.id)}>Deactivate</button></td></tr>)}
    {!materials.length && <tr><td colSpan={9} className="inventory-empty">No raw materials added yet.</td></tr>}
  </tbody></table></div>;
}

function MovementTable({ rows }: { rows: Movement[] }) {
  return <div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Date</th><th>Movement</th><th>Material</th><th>Warehouse</th><th>Quantity</th><th>Reference</th></tr></thead><tbody>
    {rows.map(m => <tr key={m.id}><td>{new Date(m.createdAt).toLocaleDateString()}</td><td>{m.type.replace(/_/g, " ")}</td><td>{m.item?.name || m.material?.name || "Unmapped item"}</td><td>{m.warehouse?.name}</td><td>{m.quantityBase} {m.unit}</td><td>{m.referenceNo || "—"}</td></tr>)}
    {!rows.length && <tr><td colSpan={6} className="inventory-empty">No stock movements recorded yet.</td></tr>}
  </tbody></table></div>;
}
