import {DiscussionContext,discussionPermission,type DocumentTarget,type ContextRequest} from "./DiscussDocumentButton";
import FloatingMessages from "./FloatingMessages";
import MessagingPage from "./MessagingPage";
import SidebarSearch, { type MenuEntry } from "./SidebarSearch";
import PendingProductionQc from "./PendingProductionQc";
import ProductionQcMaster from "./ProductionQcMaster";
import GenealogyReconciliation from "./GenealogyReconciliation";
import BatchTraceability from "./BatchTraceability";
import { useEffect, useRef, useState } from "react";
import { Activity, Boxes, ClipboardCheck, Factory, LayoutDashboard, Package, Truck, Users, Settings, Menu, CircleHelp, LogOut, Shield, KeyRound } from "lucide-react";
import WipPage from "./WipPage";
import BatchExpiry from "./BatchExpiry";
import InventoryPage, { inventoryPages } from "./InventoryPage";
import LoginPage from "./LoginPage";
import UsersPage from "./UsersPage";
import ItemsPage from "./ItemsPage";
import BomPage from "./BomPage";
import ProductionOrdersPage from "./ProductionOrdersPage";
import ProductionReceiptsPage from "./ProductionReceiptsPage";
import ProductionIssuesPage from "./ProductionIssuesPage";
import { apiJson, type AuthData } from "./api";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
type Health = { status: string; database: string; service?: string };
const legacyMenu = [
  { label: "Dashboard", icon: LayoutDashboard }, { label: "Production", icon: Factory }, { label: "Production Orders", icon: ClipboardCheck },
  { label: "Quality Control", icon: ClipboardCheck }, { label: "Bill of Materials", icon: Package }, { label: "Inventory", icon: Boxes }, { label: "Item Master", icon: Package },
  { label: "WIP Management", icon: Activity }, { label: "Clients", icon: Users },
  { label: "Dispatch", icon: Truck }, { label: "Products", icon: Package }
];

function App() {
  const [auth,setAuth]=useState<AuthData|null>(null);
  const [checking,setChecking]=useState(true);
  const [passwordOpen,setPasswordOpen]=useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState("");
  const [page, setRawPage] = useState("Dashboard");
  const [contextRequest,setContextRequest]=useState<ContextRequest|null>(null);
  const contextSequence=useRef(0);
  const [documentId,setDocumentId]=useState("");
  const [documentVisit,setDocumentVisit]=useState(0);
  const setPage=(target:string)=>{setDocumentId("");setRawPage(target);};
  const openDocument=(target:string,id:string)=>{setDocumentId(id);setDocumentVisit(v=>v+1);setRawPage(target);setSidebarOpen(false);};
  const openChatDocument=(kind:string,id:string)=>{
    const targets:Record<string,{page:string;permission:string}>={ORDER:{page:"Production Orders",permission:"production.view"},RECEIPT:{page:"Receipts from Production",permission:"production.view"},ISSUE:{page:"Issues for Production",permission:"production.view"},GRN:{page:"Inventory: View Goods Receipt",permission:"inventory.view"},BOM:{page:"Bill of Materials",permission:"production.view"},QC:{page:"Quality Inspection Register",permission:"quality.view"}};
    const target=targets[kind];
    if(!target||!id||!auth?.permissions.includes(target.permission))throw new Error("Document access unavailable. Refresh your session if your permissions changed.");
    if(kind==="GRN")setInventoryExpanded(true);else if(kind==="QC")setQualityExpanded(true);else setProductionExpanded(true);
    openDocument(target.page,id);
  };
  const [inventoryExpanded,setInventoryExpanded]=useState(false);

  const [qualityExpanded,setQualityExpanded]=useState(false);
  const [productionExpanded,setProductionExpanded]=useState(false);
  const [sidebarOpen,setSidebarOpen]=useState(false);
  useEffect(() => { fetch(`${API}/api/health`).then(async r => { if (!r.ok) throw new Error("API unavailable"); return r.json(); }).then(setHealth).catch(() => setError("Cannot connect to the API. Start the backend and check its database connection.")); }, []);

  useEffect(()=>{apiJson<AuthData>("/api/auth/me").then(setAuth).catch(()=>{}).finally(()=>setChecking(false));},[]);
  async function logout(){try{await apiJson("/api/auth/logout",{method:"POST"});}finally{setContextRequest(null);setAuth(null);setPage("Dashboard");}}
  const permissions=auth?.permissions??[];
  const availableMenu=legacyMenu.filter(item=>item.label==="Dashboard"?permissions.includes("dashboard.view"):item.label==="Item Master"?permissions.includes("inventory.view"):item.label==="Production Orders"?permissions.includes("production.view"):item.label==="Bill of Materials"?permissions.includes("production.view"):item.label==="Inventory"?permissions.includes("inventory.view"):item.label==="WIP Management"?permissions.includes("wip.view"):item.label==="Products"?permissions.includes("products.view"):item.label==="Clients"?permissions.includes("clients.view"):item.label==="Production"?permissions.includes("production.view"):item.label==="Quality Control"?permissions.includes("quality.view"):permissions.includes("dispatch.view"));
  const productionMenu=[{label:"Overview",page:"Production"},{label:"Bills of Materials",page:"Bill of Materials"},{label:"Create BOM",page:"Create BOM"},{label:"Production Orders",page:"Production Orders"},{label:"Create Production Order",page:"Create Production Order"},{label:"Issues for Production",page:"Issues for Production"},{label:"Create Issue for Production",page:"Create Issue for Production"},{label:"Receipts from Production",page:"Receipts from Production"},{label:"Create Receipt from Production",page:"Create Receipt from Production"},{label:"Batch Traceability",page:"Batch Traceability"},{label:"Historical Genealogy",page:"Historical Genealogy"}].filter(x=>permissions.includes("production.manage")||!["Create BOM","Create Production Order","Create Issue for Production","Create Receipt from Production"].includes(x.page));
  const qualityMenu=["Inspection Specifications","Create Inspection Specification","Production QC Item Setup","Pending Production QC","Quality Approvals","Quality Inspection Register","Quality Hold Register","Rejected Production Register","Quality Reports","Quality Dashboard"].filter(x=>x!=="Create Inspection Specification"||permissions.includes("quality.manage"));
  const communicationMenu=["Inbox","Compose Message","Sent Messages","Archived Messages"];
  const canMessage=!!auth?.user.active&&auth.user.role!=="CLIENT";
  const activeContext=canMessage&&contextRequest?.userId===auth?.user.id?contextRequest:null;
  function requestDiscussion(target:DocumentTarget,expectedDiscussionId?:string,origin:'register'|'notification'='register'){
    if(!auth||!canMessage||!target.id||!permissions.includes(discussionPermission[target.kind]))return false;
    const context={kind:target.kind,id:target.id,key:++contextSequence.current,userId:auth.user.id};
    setContextRequest(expectedDiscussionId?{...context,origin,expectedDiscussionId}:{...context,origin:'document'});
    return true;
  }
  function consumeDiscussion(key:number){setContextRequest(current=>current?.key===key?null:current);}
  const searchEntries:MenuEntry[]=[
    ...(canMessage?communicationMenu.map(x=>({label:x,page:x,group:"Communication"})):[]),
    ...availableMenu.filter(x=>!["Production","Production Orders","Bill of Materials","Inventory","Quality Control","Clients","Dispatch","Products"].includes(x.label)).map(x=>({label:x.label,page:x.label,group:"Workspace"})),
    ...(permissions.includes("inventory.view")?inventoryPages.map(tab=>({label:tab==="Overview"?"Inventory Overview":tab,page:tab==="Overview"?"Inventory":"Inventory: "+tab,group:"Inventory"})):[]),
    ...(permissions.includes("production.view")?productionMenu.map(x=>({...x,label:x.page==="Production"?"Production Overview":x.label,group:"Production"})):[]),
    ...(permissions.includes("quality.view")?qualityMenu.map(x=>({label:x,page:x,group:"Quality Control"})):[]),
    ...(permissions.includes("users.view")?[{label:"Users & Permissions",page:"Users & Permissions",group:"Administration"}]:[])
  ];
  function navigateSearch(entry:MenuEntry){
    setDocumentId("");setPage(entry.page);setSidebarOpen(false);
    if(entry.group==="Inventory")setInventoryExpanded(true);
    if(entry.group==="Production")setProductionExpanded(true);

    if(entry.group==="Quality Control")setQualityExpanded(true);
    requestAnimationFrame(()=>{const nav=document.querySelector(".production-sidebar");const target=nav?.querySelector(".production-subnav-item.active")||nav?.querySelector(".nav-item.active");if(target instanceof HTMLElement&&nav instanceof HTMLElement){const a=target.getBoundingClientRect(),b=nav.getBoundingClientRect();const sticky=nav.querySelector(".sidebar-search")?.getBoundingClientRect();const top=Math.max(b.top,sticky?.bottom||b.top);if(a.top<top)nav.scrollTop+=a.top-top-8;else if(a.bottom>b.bottom)nav.scrollTop+=a.bottom-b.bottom+8;}});
  }
  if(checking)return <div className="auth-loading">Checking your session…</div>;
  if(!auth)return <LoginPage onLogin={data=>{setAuth(data);setPage(data.permissions.includes("dashboard.view")?"Dashboard":"My Access");}}/>;
  return <DiscussionContext.Provider value={canMessage?{permissions,request:requestDiscussion}:null}><div className="app-shell">
    <aside className={`sidebar production-sidebar ${sidebarOpen?"sidebar-mobile-open":""}`}><div className="brand"><div className="brand-icon"><Factory size={22}/></div><div><b>Team Syon ERP</b><small>Factory Management</small></div></div><SidebarSearch key={auth.user.id} entries={searchEntries} onNavigate={navigateSearch} onReveal={()=>setSidebarOpen(true)}/><div className="nav-caption">WORKSPACE</div><nav className="production-nav">
      {permissions.includes("dashboard.view")&&<button className={page==="Dashboard"?"nav-item active":"nav-item"} onClick={()=>{setPage("Dashboard");setSidebarOpen(false);}}><LayoutDashboard size={18}/><span>Dashboard</span></button>}
      {permissions.includes("inventory.view")&&<><button aria-expanded={inventoryExpanded} className={page==="Inventory"||page.startsWith("Inventory: ")?"nav-item active":"nav-item"} onClick={()=>{setInventoryExpanded(v=>!v);setPage("Inventory");}}><Boxes size={18}/><span>Inventory</span><span className="production-nav-chevron">{inventoryExpanded?"⌄":"›"}</span></button>{inventoryExpanded&&<div className="production-subnav">{inventoryPages.map(tab=>{const target=tab==="Overview"?"Inventory":"Inventory: "+tab;return <button key={tab} aria-current={page===target?"page":undefined} className={page===target?"production-subnav-item active":"production-subnav-item"} onClick={()=>{setPage(target);setSidebarOpen(false);}}>{tab}</button>;})}</div>}</>}
      {permissions.includes("inventory.view")&&<button className={page==="Item Master"?"nav-item active":"nav-item"} onClick={()=>{setPage("Item Master");setSidebarOpen(false);}}><Package size={18}/><span>Item Master</span></button>}
      {permissions.includes("production.view")&&<><button aria-expanded={productionExpanded} className={(page.startsWith("Production")&&page!=="Production QC Item Setup")||["Bill of Materials","Create BOM","Issues for Production","Create Issue for Production","Receipts from Production","Create Receipt from Production","Batch Traceability","Historical Genealogy"].includes(page)?"nav-item active":"nav-item"} onClick={()=>{setProductionExpanded(!productionExpanded);setPage("Production");setSidebarOpen(false);}}><Factory size={18}/><span>Production</span><span className="production-nav-chevron">{productionExpanded?"⌄":"›"}</span></button>{productionExpanded&&<div className="production-subnav">{productionMenu.map(x=><button key={x.page} aria-current={page===x.page?"page":undefined} className={page===x.page?"production-subnav-item active":"production-subnav-item"} onClick={()=>{setDocumentId("");setPage(x.page);setSidebarOpen(false);}}>{x.label}</button>)}</div>}</>}
      {permissions.includes("quality.view")&&<><button className={["Inspection Specifications","Create Inspection Specification","Production QC Item Setup","Pending Production QC","Quality Approvals","Quality Inspection Register","Quality Hold Register","Rejected Production Register","Quality Reports","Quality Dashboard"].includes(page)?"nav-item active":"nav-item"} aria-expanded={qualityExpanded} onClick={()=>setQualityExpanded(v=>!v)}><ClipboardCheck size={18}/><span>Quality Control</span><span>{qualityExpanded?"⌄":"›"}</span></button>{qualityExpanded&&<div className="production-subnav">{qualityMenu.map(x=><button key={x} className={page===x?"production-subnav-item active":"production-subnav-item"} onClick={()=>{setPage(x);setSidebarOpen(false);}}>{x}</button>)}</div>}</>}
      {availableMenu.filter(x=>!["Dashboard","Production","Production Orders","Bill of Materials","Inventory","Item Master","Quality Control"].includes(x.label)).map(({label,icon:Icon})=><button key={label} className={page===label?"nav-item active":"nav-item"} onClick={()=>{setPage(label);setSidebarOpen(false);}}><Icon size={18}/><span>{label}</span></button>)}
      </nav>{permissions.includes("users.view")&&<><div className="nav-caption">ADMINISTRATION</div><button className={page==="Users & Permissions"?"nav-item active":"nav-item"} onClick={()=>setPage("Users & Permissions")}><Shield size={18}/><span>Users & Permissions</span></button></>}<div className="sidebar-bottom"><button className="nav-item" onClick={()=>setPasswordOpen(true)}><KeyRound size={18}/><span>Change Password</span></button><button className="nav-item" onClick={()=>void logout()}><LogOut size={18}/><span>Sign out</span></button></div></aside>
    <main className="main"><header className="topbar"><button className="icon-button" aria-label="Toggle navigation" onClick={()=>setSidebarOpen(v=>!v)}><Menu size={20}/></button><div className="breadcrumb">Workspace <span>/</span> {page}</div><div className="top-right"><span className="today">{auth.user.name} · {auth.user.role}</span><div className="avatar">{auth.user.name.slice(0,2).toUpperCase()}</div></div></header>
      {canMessage&&communicationMenu.includes(page)?<MessagingPage key={auth.user.id+page} mode={page} userId={auth.user.id} onNavigate={setPage}/> : ["Pending Production QC", "Quality Approvals", "Quality Inspection Register", "Quality Hold Register", "Rejected Production Register", "Quality Reports", "Quality Dashboard"].includes(page) ? <PendingProductionQc key={page+documentVisit+":"+documentId} initialDocumentId={documentId} mode={page} canApprove={permissions.includes("quality.approve")} canManage={permissions.includes("quality.manage")}/> : ["Inspection Specifications","Create Inspection Specification","Production QC Item Setup"].includes(page) ? <ProductionQcMaster key={page} mode={page} canManage={permissions.includes("quality.manage")} onNavigate={setPage}/> : page === "Users & Permissions" ? <UsersPage canManage={permissions.includes("users.manage")}/> : page === "My Access" ? <section className="page"><h1>Access pending</h1><p>Contact your administrator to enable access to your assigned records.</p></section> : page === "Production" ? <ProductionHome onNavigate={setPage} canManage={permissions.includes("production.manage")}/> : page === "Historical Genealogy" ? <GenealogyReconciliation canCreate={permissions.includes("production.manage")} canApprove={permissions.includes("production.genealogy.approve")} userId={auth.user.id}/> : page === "Batch Traceability" ? <BatchTraceability openDocument={openDocument}/> : page === "Production Orders" ? <ProductionOrdersPage initialOrderId={documentId} key={"orders-list"+documentVisit+":"+documentId} canManage={permissions.includes("production.manage")}/> : page === "Create Production Order" ? <ProductionOrdersPage key="orders-create" canManage={permissions.includes("production.manage")} initialView="form"/> : page === "Bill of Materials" ? <BomPage key={"bom-list"+documentVisit+":"+documentId} initialDocumentId={documentId} canManage={permissions.includes("production.manage")}/> : page === "Create BOM" ? <BomPage key="bom-create" canManage={permissions.includes("production.manage")} initialView="form"/> : page === "Issues for Production" ? <ProductionIssuesPage key={"issues-list"+documentVisit+":"+documentId} initialDocumentId={documentId} canManage={permissions.includes("production.manage")}/> : page === "Create Issue for Production" ? <ProductionIssuesPage createMode canManage={permissions.includes("production.manage")}/> : page === "Receipts from Production" ? <ProductionReceiptsPage initialDocumentId={documentId} key={"receipt-list"+documentVisit+":"+documentId} canManage={permissions.includes("production.manage")}/> : page === "Create Receipt from Production" ? <ProductionReceiptsPage key="receipt-create" createMode canManage={permissions.includes("production.manage")}/> : page === "Item Master" ? <ItemsPage canManage={permissions.includes("inventory.master.manage")}/> : page === "WIP Management" ? <WipPage onBack={() => setPage("Dashboard")}/> : ["Inventory: Batch Expiry Dashboard","Inventory: Batch Expiry Register","Inventory: Expiring Soon","Inventory: Expired Stock Register","Inventory: FEFO Allocation","Inventory: FEFO Override History"].includes(page) ? <BatchExpiry key={page} mode={page.slice(11)}/> : (page === "Inventory" || page.startsWith("Inventory: ")) ? <InventoryPage key={"inventory"+documentVisit} initialDocumentId={documentId} onBack={() => setPage("Dashboard")} tab={page==="Inventory"?"Overview":page.slice(11)} setTab={tab=>setPage(tab==="Overview"?"Inventory":"Inventory: "+tab)}/> : <section className="page"><div className="page-heading"><div><p className="eyebrow">OVERVIEW</p><h1>Good morning</h1><p className="muted">Here is your factory's operational snapshot.</p></div><div className="date-chip">Production & Inventory</div></div><div className={health?.status === "ok" ? "connection good" : "connection"}><span className="status-dot"/>{health?.status === "ok" ? "API connected · Database connected" : error || "Checking API connection…"}</div><div className="stats-grid"><Stat title="Today's Production" value="—" note="Production entries will appear here" icon={<Factory/>}/><Stat title="Quality Accepted" value="—" note="Accepted quantity" icon={<ClipboardCheck/>}/><Stat title="Finished Stock" value="—" note="Approved stock on hand" icon={<Boxes/>}/><Stat title="Pending Dispatch" value="—" note="Orders awaiting dispatch" icon={<Truck/>}/></div><div className="content-grid"><section className="panel"><div className="panel-head"><div><h2>Production progress</h2><p className="muted">Plan vs accepted production</p></div><span className="tag">This quarter</span></div><div className="empty-state"><div className="empty-icon"><Activity size={25}/></div><b>No production plan yet</b><p>Create a production plan to start tracking target achievement.</p></div></section><section className="panel"><div className="panel-head"><div><h2>Quick actions</h2><p className="muted">Common factory tasks</p></div></div><div className="quick-list"><Quick label="Add product" desc="Create a product master record" icon={<Package/>}/><Quick label="Add client" desc="Create a customer or party record" icon={<Users/>}/><Quick label="Enter production" desc="Record daily production" icon={<Factory/>}/><button className="quick-action" onClick={() => setPage(permissions.includes("wip.view")?"WIP Management":"My Access")}><span className="quick-icon"><Activity/></span><span><b>Open WIP Management</b><small>Track outside finishing material</small></span><span className="chevron">›</span></button></div></section></div><p className="footer-note">FactoryOS starter · Modules are being implemented step by step.</p></section>}
    </main>{canMessage&&<FloatingMessages key={auth.user.id} userId={auth.user.id} onOpenDocument={openChatDocument} onOpenDiscussion={target=>requestDiscussion(target,target.threadId,target.origin??'register')} contextRequest={activeContext} onContextConsumed={consumeDiscussion}/>}{passwordOpen&&<ChangePassword onClose={()=>setPasswordOpen(false)} onChanged={()=>{setPasswordOpen(false);setContextRequest(null);setAuth(null);}}/>}
  </div></DiscussionContext.Provider>;
}
function ProductionHome({onNavigate,canManage}:{onNavigate:(page:string)=>void;canManage:boolean}){
 const cards=[{title:"Bills of Materials",desc:"Review revisions and active formulations",icon:Package,page:"Bill of Materials"},{title:"Create Bill of Materials",desc:"Create a new draft formulation",icon:Package,page:"Create BOM",manage:true},{title:"Production Orders",desc:"Plan and monitor manufacturing orders",icon:ClipboardCheck,page:"Production Orders"},{title:"Create Production Order",desc:"Plan a new manufacturing run",icon:ClipboardCheck,page:"Create Production Order",manage:true},{title:"Issues for Production",desc:"View posted production issues",icon:Boxes,page:"Issues for Production"},{title:"Create Issue for Production",desc:"Select batches and post material issues",icon:Boxes,page:"Create Issue for Production",manage:true},{title:"Receipts from Production",desc:"View posted production receipts",icon:Factory,page:"Receipts from Production"},{title:"Create Receipt from Production",desc:"Receive manufactured output",icon:Factory,page:"Create Receipt from Production",manage:true}];
 return <section className="page production-home"><div className="page-heading"><div><p className="eyebrow">MANUFACTURING</p><h1>Production</h1><p className="muted">Choose an activity to continue.</p></div></div><div className="production-tile-grid">{cards.filter(c=>!c.manage||canManage).map(({title,desc,icon:Icon,page})=><button className="production-tile" key={page} onClick={()=>onNavigate(page)}><span className="production-tile-icon"><Icon size={24}/></span><strong>{title}</strong><small>{desc}</small><span className="production-tile-link">Open →</span></button>)}</div></section>;
}
function ChangePassword({onClose,onChanged}:{onClose:()=>void;onChanged:()=>void}){
 const [current,setCurrent]=useState(""),[next,setNext]=useState(""),[error,setError]=useState("");
 async function save(e:React.FormEvent){e.preventDefault();try{await apiJson("/api/auth/change-password",{method:"POST",body:JSON.stringify({currentPassword:current,newPassword:next})});onChanged();}catch(err){setError(err instanceof Error?err.message:"Could not change password");}}
 return <div className="modal-backdrop"><div className="users-dialog"><h2>Change Password</h2><form onSubmit={e=>void save(e)}><label>Current password<input type="password" required value={current} onChange={e=>setCurrent(e.target.value)}/></label><label>New password (12+ characters)<input type="password" minLength={12} required value={next} onChange={e=>setNext(e.target.value)}/></label>{error&&<p className="login-alert">{error}</p>}<div className="users-dialog-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button className="primary-btn">Change password</button></div></form></div></div>;
}
function Stat({title,value,note,icon}:{title:string;value:string;note:string;icon:React.ReactNode}) { return <div className="stat-card"><div className="stat-top"><span>{title}</span><span className="stat-icon">{icon}</span></div><strong>{value}</strong><small>{note}</small></div>; }
function Quick({label,desc,icon}:{label:string;desc:string;icon:React.ReactNode}) { return <button className="quick-action"><span className="quick-icon">{icon}</span><span><b>{label}</b><small>{desc}</small></span><span className="chevron">›</span></button>; }
export default App;
