import {useEffect,useState} from 'react';
import {Download,ExternalLink,FileImage,FileText,FolderOpen,RefreshCw,Search} from 'lucide-react';
import {apiJson} from './api';

export type SharedTab='chat'|'files'|'documents';
type FileRow={messageId:string;createdAt:string;senderName:string;senderId:string;name:string;size:number;fileType:'PDF'|'IMAGE'|'OTHER'};
type DocumentRow={messageId:string;createdAt:string;senderName:string;senderId:string;kind:string|null;title:string|null;detail:string|null;status:string|null;state:'AVAILABLE'|'LEGACY'|'UNAVAILABLE'};
type RegisterRow=FileRow|DocumentRow;
type RegisterPage={rows:RegisterRow[];nextBefore:string|null};
type Result={key:string;page:RegisterPage};
const fileTypes=[['ALL','All files'],['PDF','PDF'],['IMAGE','Images'],['OTHER','Other']];
const documentTypes=[['ALL','All documents'],['ORDER','Production order'],['RECEIPT','Production receipt'],['ISSUE','Material issue'],['GRN','Goods receipt (GRN)'],['BOM','BOM revision'],['QC','Production QC'],['LEGACY','Older references'],['UNAVAILABLE','Unavailable']];
const labels:Record<string,string>=Object.fromEntries(documentTypes);
const stamp=(iso:string)=>new Date(iso).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});

export default function ChatSharedRegister({conversationId,tab,active,busy,userId,onDownload,onViewDocument}:{
 conversationId:string;tab:Exclude<SharedTab,'chat'>;active:boolean;busy:boolean;userId:string;
 onDownload:(messageId:string,name:string)=>void;onViewDocument:(messageId:string,openRecord:boolean)=>void;
}){
 const [query,setQuery]=useState(''),[type,setType]=useState('ALL'),[sharedBy,setSharedBy]=useState('all');
 const [cursors,setCursors]=useState<(string|null)[]>([null]);
 const [result,setResult]=useState<Result|null>(null),[failure,setFailure]=useState<{key:string;message:string}|null>(null);
 const [refresh,setRefresh]=useState(0),[working,setWorking]=useState(false);
 const before=cursors[cursors.length-1],q=query.trim();
 const requestKey=JSON.stringify([conversationId,tab,type,q,sharedBy,before,refresh]);
 const page=active&&result?.key===requestKey?result.page:null;
 const error=active&&failure?.key===requestKey?failure.message:'';

 useEffect(()=>{
  if(!active){setResult(null);setFailure(null);setWorking(false);return;}
  const controller=new AbortController();
  const params=new URLSearchParams({tab,type,q,sharedBy});
  if(before)params.set('before',before);
  let pending=false;
  async function load(){
   if(pending||controller.signal.aborted)return;
   pending=true;
   setWorking(true);
   try{
    const data=await apiJson<RegisterPage>(`/api/chat/${encodeURIComponent(conversationId)}/shared?${params}`,{signal:controller.signal});
    if(!controller.signal.aborted){setResult({key:requestKey,page:data});setFailure(null);}
   }catch(e){
    if(!controller.signal.aborted){setResult(null);setFailure({key:requestKey,message:e instanceof Error?e.message:'Shared content unavailable'});}
   }finally{
    pending=false;
    if(!controller.signal.aborted)setWorking(false);
   }
  }
  // Debounce query edits, cancel obsolete work, and invalidate on live chat changes.
  const timer=window.setTimeout(()=>void load(),250);
  const poll=window.setInterval(()=>void load(),15000);
  const live=()=>void load();
  window.addEventListener('erp-chat-live',live);
  return()=>{controller.abort();window.clearTimeout(timer);window.clearInterval(poll);window.removeEventListener('erp-chat-live',live);};
 },[active,conversationId,tab,type,q,sharedBy,before,requestKey]);

 function resetPage(){setCursors([null]);}
 function clearFilters(){setQuery('');setType('ALL');setSharedBy('all');resetPage();}
 const filtered=!!q||type!=='ALL'||sharedBy!=='all';
 const loading=active&&!page&&!error;

 return <section className="ts-shared-register" aria-label={tab==='files'?'Shared files':'Shared ERP documents'} aria-busy={loading}>
  <div className="ts-shared-heading">
   <div><h3>{tab==='files'?'Shared files':'Shared ERP documents'}</h3><small>{tab==='files'?'Attachments from this conversation':'References shared in this conversation'}</small></div>
   <button type="button" title="Refresh register" aria-label="Refresh register" disabled={busy||working} onClick={()=>setRefresh(v=>v+1)}><RefreshCw size={16}/></button>
  </div>
  <div className="ts-shared-filters">
   <label className="ts-shared-search"><Search size={16}/><input maxLength={120} aria-label={tab==='files'?'Search shared files':'Search shared documents'} placeholder={tab==='files'?'Search file name or sender':'Search document number, item or sender'} value={query} onChange={e=>{setQuery(e.target.value);resetPage();}}/></label>
   <div className="ts-shared-selects">
    <label><span>Type</span><select value={type} onChange={e=>{setType(e.target.value);resetPage();}}>{(tab==='files'?fileTypes:documentTypes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label><span>Shared by</span><select value={sharedBy} onChange={e=>{setSharedBy(e.target.value);resetPage();}}><option value="all">Everyone</option><option value="me">Me</option><option value="others">Others</option></select></label>
    {filtered&&<button type="button" className="ts-shared-clear" onClick={clearFilters}>Clear filters</button>}
   </div>
  </div>
  <div className="ts-shared-list" aria-live="polite">
   {error?<div className="ts-shared-empty" role="alert"><b>{error}</b><button type="button" onClick={()=>{resetPage();setRefresh(v=>v+1);}}>Retry from first page</button></div>:loading?<div className="ts-shared-empty">Loading shared {tab==='files'?'files':'documents'}…</div>:page&&!page.rows.length?<div className="ts-shared-empty"><FolderOpen size={32}/><b>{filtered?'No matching results':cursors.length>1?'No more results':tab==='files'?'No shared files yet':'No shared ERP documents yet'}</b>{filtered&&<button type="button" onClick={clearFilters}>Clear filters</button>}</div>:page?.rows.map(row=>{
    const file='fileType' in row;
    const available=!file&&row.state==='AVAILABLE'&&!!row.kind&&!!row.title;
    const title=file?row.name:available?row.title:row.state==='LEGACY'?'Older ERP reference':'Document unavailable';
    return <article className="ts-shared-row" key={row.messageId}>
     <span className={'ts-shared-icon'+(file&&row.fileType==='PDF'?' pdf':'')} aria-hidden="true">{file&&row.fileType==='IMAGE'?<FileImage size={22}/>:<FileText size={22}/>}</span>
     <div className="ts-shared-row-details">
      <b title={title??undefined}>{title}</b>
      {file?<small>{row.fileType==='OTHER'?'File':row.fileType} · {Math.ceil(row.size/1024)} KiB</small>:available?<><small>{labels[row.kind!]||'ERP document'}{row.status?' · '+row.status:''}</small>{row.detail&&<small>{row.detail}</small>}</>:<small>{row.state==='LEGACY'?'Ask the sender to reshare using a stable reference.':'You may not have access, or the record no longer exists.'}</small>}
      <small><span>{row.senderId===userId?'You':row.senderName}</span> · {stamp(row.createdAt)}</small>
     </div>
     <div className="ts-shared-row-actions">
      {file?<button type="button" disabled={busy} onClick={()=>onDownload(row.messageId,row.name)}><Download size={16}/> Download</button>:available?<><button type="button" disabled={busy} onClick={()=>onViewDocument(row.messageId,false)}>Details</button><button type="button" className="primary" disabled={busy} onClick={()=>onViewDocument(row.messageId,true)}><ExternalLink size={15}/> Open</button></>:null}
     </div>
    </article>;
   })}
  </div>
  <footer className="ts-shared-pages">
   <button type="button" disabled={cursors.length===1||working||busy} onClick={()=>setCursors(old=>old.slice(0,-1))}>Previous</button>
   <small>Page {cursors.length}{page?' · '+page.rows.length+' shown':''}</small>
   <button type="button" disabled={!page?.nextBefore||working||busy} onClick={()=>{const next=page?.nextBefore;if(next)setCursors(old=>[...old,next]);}}>Next</button>
  </footer>
 </section>;
}
