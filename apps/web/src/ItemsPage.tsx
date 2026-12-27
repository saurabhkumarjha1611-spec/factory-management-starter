import { useEffect, useState } from "react";
import ShelfLife from "./ShelfLife";
import { apiJson } from "./api";
type Tracking="NONE"|"BATCH"|"SERIAL";
type Warehouse={id:string;code:string;name:string;active:boolean};
type OpeningRow={trackingKey:string;quantityBase:string};
type OpeningSummary={warehouseId:string;warehouseName:string;warehouseCode:string;stockBaseQty:number;allocatedBaseQty:number;reconciled:boolean;allocations:OpeningRow[]};
type Kind="RAW_MATERIAL"|"PACKAGING"|"CONSUMABLE"|"SEMI_FINISHED"|"FINISHED_GOOD"|"SERVICE";
type Item={id:string;code:string;name:string;kind:Kind;trackingMethod:Tracking;groupName:string|null;inventoryUom:string;purchaseUom:string|null;salesUom:string|null;inventoryItem:boolean;purchaseItem:boolean;salesItem:boolean;active:boolean;minStock:string;hsnSac:string|null;description:string|null;legacyRawMaterialId:string|null;legacyProductId:string|null;uoms:{unitName:string;factorToBase:string}[]};
const kinds:Kind[]=["RAW_MATERIAL","PACKAGING","CONSUMABLE","SEMI_FINISHED","FINISHED_GOOD","SERVICE"];
const blank={code:"",name:"",kind:"RAW_MATERIAL" as Kind,trackingMethod:"NONE" as Tracking,groupName:"",inventoryUom:"pcs",purchaseUom:"pcs",salesUom:"pcs",inventoryItem:true,purchaseItem:true,salesItem:false,description:"",minStock:0,hsnSac:"",active:true};
export default function ItemsPage({canManage}:{canManage:boolean}){
 const [items,setItems]=useState<Item[]>([]),[search,setSearch]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [warehouses,setWarehouses]=useState<Warehouse[]>([]);
 const [allocationItem,setAllocationItem]=useState<Item|null>(null),[allocationSummary,setAllocationSummary]=useState<OpeningSummary[]>([]),[allocationWarehouse,setAllocationWarehouse]=useState(""),[allocationText,setAllocationText]=useState(""),[allocationBusy,setAllocationBusy]=useState(false);
 const [shelf,setShelf]=useState<Item|null>(null);
 const [editing,setEditing]=useState<string|null>(null),[open,setOpen]=useState(false),[form,setForm]=useState({...blank}),[busy,setBusy]=useState(false);
 async function load(){try{setError("");setItems(await apiJson<Item[]>("/api/items?all=true"));}catch(e){setError(String(e));}}
 useEffect(()=>{void load();},[]);
 async function openAllocations(i:Item){
  setError("");setNotice("");
  try{const result=await apiJson<{warehouses:OpeningSummary[]}>(`/api/items/${i.id}/opening-summary`);
   setAllocationItem(i);setAllocationSummary(result.warehouses);
   const first=result.warehouses[0];setAllocationWarehouse(first?.warehouseId??"");setAllocationText(first?.allocations.map(a=>`${a.trackingKey},${a.quantityBase}`).join("\n")??"");
  }catch(e){setError(e instanceof Error?e.message:String(e));}
 }
 function selectAllocationWarehouse(id:string){setAllocationWarehouse(id);const w=allocationSummary.find(x=>x.warehouseId===id);setAllocationText(w?.allocations.map(a=>`${a.trackingKey},${a.quantityBase}`).join("\n")??"");}
 async function saveAllocations(){if(!allocationItem||!allocationWarehouse)return;
  const lines=allocationText.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const allocations=lines.map((line,index)=>{const comma=line.lastIndexOf(",");if(comma<1)throw new Error(`Line ${index+1}: use BatchOrSerial,Quantity`);const trackingKey=line.slice(0,comma).trim(),quantityBase=Number(line.slice(comma+1).trim());if(!trackingKey||!Number.isFinite(quantityBase)||quantityBase<=0)throw new Error(`Line ${index+1}: invalid key or quantity`);return {trackingKey,quantityBase};});
  setAllocationBusy(true);setError("");
  try{await apiJson(`/api/items/${allocationItem.id}/opening-allocations/${allocationWarehouse}`,{method:"PUT",body:JSON.stringify({allocations})});
   await openAllocations(allocationItem);setAllocationWarehouse(allocationWarehouse);
   setAllocationText(allocations.map(a=>`${a.trackingKey},${a.quantityBase}`).join("\n"));setNotice("Opening allocation saved; inventory stock has not changed.");
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setAllocationBusy(false);}
 }

 async function removeItem(i:Item){
  if(!window.confirm(`Permanently delete item ${i.code} — ${i.name}?\n\nThis cannot be undone. Items with transaction history cannot be deleted.`))return;
  setError("");setNotice("");
  try{await apiJson(`/api/items/${i.id}`,{method:"DELETE"});setNotice(`Deleted ${i.code}`);await load();}
  catch(e){setError(e instanceof Error?e.message:"Deletion failed. Deactivate this item instead.");}
 }
 function edit(i:Item){setEditing(i.id);setForm({code:i.code,name:i.name,kind:i.kind,trackingMethod:i.trackingMethod,groupName:i.groupName??"",inventoryUom:i.inventoryUom,purchaseUom:i.purchaseUom??"",salesUom:i.salesUom??"",inventoryItem:i.inventoryItem,purchaseItem:i.purchaseItem,salesItem:i.salesItem,description:i.description??"",minStock:Number(i.minStock),hsnSac:i.hsnSac??"",active:i.active});setOpen(true);}
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");try{
  const payload={...form,groupName:form.groupName||null,description:form.description||null,hsnSac:form.hsnSac||null,purchaseUom:form.purchaseUom||null,salesUom:form.salesUom||null};
  await apiJson(editing?`/api/items/${editing}`:"/api/items",{method:editing?"PATCH":"POST",body:JSON.stringify(payload)});
  setNotice(editing?"Item updated":"Item created");setOpen(false);setEditing(null);setForm({...blank});await load();
 }catch(e){setError(e instanceof Error?e.message:"Save failed");}finally{setBusy(false);}}
 const filtered=items.filter(i=>(i.code+" "+i.name+" "+i.kind).toLowerCase().includes(search.toLowerCase()));
 return <section className="page"><div className="page-heading"><div><p className="eyebrow">INVENTORY / MASTER DATA</p><h1>Item Master Data</h1><p className="muted">Unified purchasing, inventory and sales item catalog</p></div>{canManage&&<button className="primary-btn" onClick={()=>{setEditing(null);setForm({...blank});setOpen(true);}}>Add Item</button>}</div>
 {error&&<div className="inventory-error">{error}</div>}{notice&&<p>{notice}</p>}
 <div className="panel" style={{padding:20}}><input aria-label="Search items" placeholder="Search code, name or type" value={search} onChange={e=>setSearch(e.target.value)}/><button className="secondary-btn" onClick={()=>void load()}>Refresh</button><p className="muted">{filtered.length} items · {items.filter(i=>i.active).length} active</p>
 <div style={{overflowX:"auto"}}><table className="users-table"><thead><tr><th>Item Code</th><th>Name</th><th>Type</th><th>Group</th><th>Inventory UoM</th><th>Tracking</th><th>Purpose</th><th>Status</th><th></th></tr></thead><tbody>{filtered.map(i=><tr key={i.id}><td>{i.code}</td><td>{i.name}</td><td>{i.kind.replace(/_/g," ")}</td><td>{i.groupName||"—"}</td><td>{i.inventoryUom}</td><td>{i.trackingMethod}</td><td>{[i.inventoryItem?"Inventory":"",i.purchaseItem?"Purchase":"",i.salesItem?"Sales":""].filter(Boolean).join(", ")}</td><td>{i.active?"Active":"Inactive"}</td><td>{canManage&&<><button className="secondary-btn" onClick={()=>edit(i)}>Edit</button> {i.trackingMethod==="BATCH"&&i.inventoryItem&&i.active&&<button className="secondary-btn" onClick={()=>setShelf(i)}>Shelf Life</button>} {i.trackingMethod!=="NONE"&&<button className="secondary-btn" onClick={()=>void openAllocations(i)}>Opening Allocation</button>} <button className="secondary-btn" style={{color:"#b42318"}} onClick={()=>void removeItem(i)}>Delete</button></>}</td></tr>)}</tbody></table></div></div>
 {shelf&&<ShelfLife item={shelf} close={()=>setShelf(null)}/>}
 {allocationItem&&<div className="modal-backdrop"><div className="users-dialog" style={{maxHeight:"85vh",overflowY:"auto",minWidth:"min(600px,95vw)"}}>
 <h2>Opening {allocationItem.trackingMethod==="SERIAL"?"Serial":"Batch"} Allocation</h2>
 <p>{allocationItem.code} — {allocationItem.name} ({allocationItem.inventoryUom})</p>
 <p className="muted">Staging only: no inventory movements are created and live tracking is not yet enabled. Every warehouse must reconcile independently.</p>
 <label>Warehouse<select value={allocationWarehouse} onChange={e=>selectAllocationWarehouse(e.target.value)}>{allocationSummary.map(w=><option key={w.warehouseId} value={w.warehouseId}>{w.warehouseCode} — {w.warehouseName}</option>)}</select></label>
 {(()=>{const w=allocationSummary.find(x=>x.warehouseId===allocationWarehouse);return w?<div className="panel" style={{padding:12,marginBottom:12}}><strong>Warehouse stock: {w.stockBaseQty} {allocationItem.inventoryUom}</strong><p>Saved allocation: {w.allocatedBaseQty} {allocationItem.inventoryUom} · {w.reconciled?"Reconciled":"Not reconciled"}</p></div>:null;})()}
 <label>{allocationItem.trackingMethod==="SERIAL"?"Serial number,1 (one per line)":"Batch number,quantity (one per line)"}<textarea rows={8} style={{width:"100%"}} placeholder={allocationItem.trackingMethod==="SERIAL"?"SN-001,1\nSN-002,1":"LOT-A,200\nLOT-B,300"} value={allocationText} onChange={e=>setAllocationText(e.target.value)}/></label>
 <p className="muted">The sum must exactly equal the warehouse stock. Use a blank allocation only for zero stock. Serial numbers must be unique across warehouses.</p>
 <div className="users-dialog-actions"><button className="secondary-btn" onClick={()=>setAllocationItem(null)}>Close</button><button className="primary-btn" disabled={!canManage||allocationBusy||!allocationWarehouse} onClick={()=>void saveAllocations()}>{allocationBusy?"Saving…":"Save Opening Allocation"}</button></div>
 </div></div>}
 {open&&<div className="modal-backdrop"><div className="users-dialog" style={{maxHeight:"85vh",overflowY:"auto"}}><h2>{editing?"Edit Item":"New Item"}</h2><form onSubmit={e=>void save(e)}>
 <label>Item Code<input required value={form.code} onChange={e=>setForm({...form,code:e.target.value})}/></label>
 <label>Item Name<input required minLength={2} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
 <label>Item Type<select value={form.kind} onChange={e=>setForm({...form,kind:e.target.value as Kind})}>{kinds.map(k=><option key={k} value={k}>{k.replace(/_/g," ")}</option>)}</select></label>
 <label>Serial / Batch Management<select value={form.trackingMethod} onChange={e=>setForm({...form,trackingMethod:e.target.value as Tracking})}><option value="NONE">None (unmanaged)</option><option value="BATCH">Batch-managed</option><option value="SERIAL">Serial-managed</option></select></label>
 <p className="muted">Opening allocations are staging records only. Live serial/batch enforcement is not active yet. Currently supported for purchased inventory raw materials.</p>
 <label>Item Group<input value={form.groupName} onChange={e=>setForm({...form,groupName:e.target.value})}/></label>
 <label>Description<input value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
 <label>Inventory UoM<input required value={form.inventoryUom} onChange={e=>setForm({...form,inventoryUom:e.target.value})}/></label>
 <label>Purchase UoM<input value={form.purchaseUom} onChange={e=>setForm({...form,purchaseUom:e.target.value})}/></label>
 <label>Sales UoM<input value={form.salesUom} onChange={e=>setForm({...form,salesUom:e.target.value})}/></label>
 <label>Minimum Stock<input type="number" min="0" step="0.0001" value={form.minStock} onChange={e=>setForm({...form,minStock:Number(e.target.value)})}/></label>
 <label>HSN/SAC<input value={form.hsnSac} onChange={e=>setForm({...form,hsnSac:e.target.value})}/></label>
 <label><input type="checkbox" checked={form.inventoryItem} onChange={e=>setForm({...form,inventoryItem:e.target.checked})}/> Inventory Item</label>
 <label><input type="checkbox" checked={form.purchaseItem} onChange={e=>setForm({...form,purchaseItem:e.target.checked})}/> Purchase Item</label>
 <label><input type="checkbox" checked={form.salesItem} onChange={e=>setForm({...form,salesItem:e.target.checked})}/> Sales Item</label>
 <label><input type="checkbox" checked={form.active} onChange={e=>setForm({...form,active:e.target.checked})}/> Active</label>
 <div className="users-dialog-actions"><button type="button" className="secondary-btn" onClick={()=>setOpen(false)}>Cancel</button><button disabled={busy} className="primary-btn">{busy?"Saving…":"Save Item"}</button></div>
 </form></div></div>}</section>;
}
